/**
 * KOGNITI MINDS PRIVATE LIMITED - Real-Time Website Live Traffic Router (Express)
 * Mirrors public/api/live-traffic.php for local Node development & automated testing.
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const STORAGE_DIR = path.join(ROOT_DIR, 'data', 'storage');
const STATE_FILE = path.join(STORAGE_DIR, 'live_traffic.json');

export const liveTrafficRouter = express.Router();

const ACTIVE_WINDOW_SEC = 300; // 5-minute Shopify-style active visitor window

const ensureStorageDir = () => {
  if (!fs.existsSync(STORAGE_DIR)) {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
  }
};

const readState = () => {
  ensureStorageDir();
  const empty = { sessions: {}, dailyStats: {}, minuteBuckets: {}, recentEvents: [] };
  if (!fs.existsSync(STATE_FILE)) return empty;
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      sessions: parsed?.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      dailyStats: parsed?.dailyStats && typeof parsed.dailyStats === 'object' ? parsed.dailyStats : {},
      minuteBuckets: parsed?.minuteBuckets && typeof parsed.minuteBuckets === 'object' ? parsed.minuteBuckets : {},
      recentEvents: Array.isArray(parsed?.recentEvents) ? parsed.recentEvents : [],
    };
  } catch {
    return empty;
  }
};

const writeState = (state) => {
  ensureStorageDir();
  const tmp = `${STATE_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state), 'utf8');
  fs.renameSync(tmp, STATE_FILE);
};

const readCollection = (name) => {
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

const isAdminAuthorized = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const roleHdr = String(req.headers['x-admin-role'] || '').toLowerCase();
  const queryRole = String(req.query.admin_role || req.query.role || '').toLowerCase();
  return (
    auth.includes('super_admin') ||
    auth.includes('admin') ||
    roleHdr === 'super_admin' ||
    roleHdr === 'admin' ||
    queryRole === 'super_admin' ||
    queryRole === 'admin'
  );
};

const toIstDate = (tsSec) => {
  const d = new Date((tsSec + 19800) * 1000);
  return d.toISOString().slice(0, 10);
};

const toIstMinuteKey = (tsSec) => {
  const d = new Date((tsSec + 19800) * 1000);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)}`;
};

const detectBrowserOs = (ua = '') => {
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\/|CriOS\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\/|FxiOS\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  let os = 'Web';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} · ${os}`;
};

const isCrawlerUa = (ua = '') =>
  /(googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|facebookexternalhit|twitterbot)/i.test(ua);

const inferLocation = (req, timezone = '') => {
  const country = String(req.headers['cf-ipcountry'] || req.headers['x-country-code'] || '').trim();
  const city = String(req.headers['cf-ipcity'] || req.headers['x-vercel-ip-city'] || '').trim();
  if (city && country) return `${city}, ${country}`;
  if (country === 'IN' || /Kolkata|Calcutta/i.test(timezone)) return 'India (IST)';
  if (country) return country;
  return timezone || 'India / Global';
};

const pruneSessions = (state, nowSec) => {
  for (const [sid, sess] of Object.entries(state.sessions)) {
    if (nowSec - Number(sess?.lastSeen || 0) > ACTIVE_WINDOW_SEC) {
      delete state.sessions[sid];
    }
  }
};

const handleAction = (req, res) => {
  const action = String(req.params.action || req.query.action || 'snapshot').toLowerCase();
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body && typeof body === 'object' ? body : {};

  if (req.method === 'POST' && (action === 'ping' || action === 'leave')) {
    const ua = String(req.headers['user-agent'] || '');
    if (isCrawlerUa(ua)) {
      return res.json({ success: true, ignored: 'crawler' });
    }

    const sessionId = String(body.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const visitorId = String(body.visitorId || sessionId).replace(/[^a-zA-Z0-9_-]/g, '');
    const reqPath = String(body.path || '/').trim().slice(0, 180) || '/';

    if (reqPath.toLowerCase().startsWith('/admin') || body.isAdmin) {
      return res.json({ success: true, ignored: 'admin_route' });
    }

    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'Missing sessionId' });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const isLeaving = action === 'leave' || Boolean(body.leaving);
    const state = readState();
    pruneSessions(state, nowSec);

    if (isLeaving) {
      delete state.sessions[sessionId];
      writeState(state);
      return res.json({ success: true, status: 'left' });
    }

    const title = String(body.title || 'Home').trim().slice(0, 120);
    const portal = String(body.portal || 'B2C').trim().slice(0, 32) || 'B2C';
    let device = String(body.deviceType || 'Desktop').trim();
    device = device.charAt(0).toUpperCase() + device.slice(1).toLowerCase();
    if (!['Mobile', 'Tablet', 'Desktop'].includes(device)) {
      if (/iPad|Tablet/i.test(ua)) device = 'Tablet';
      else if (/Mobile|Android|iPhone/i.test(ua)) device = 'Mobile';
      else device = 'Desktop';
    }
    const source = String(body.source || 'Direct').trim().slice(0, 48) || 'Direct';
    const eventType = String(body.eventType || 'heartbeat').trim();
    const cartCount = Math.max(0, Number(body.cartCount || 0));
    const isCheckout = Boolean(body.isCheckout);
    const isAuthenticated = Boolean(body.isAuthenticated);
    const timezone = String(body.timezone || 'Asia/Kolkata').trim().slice(0, 64);

    const existing = state.sessions[sessionId] || null;
    const isNewSession = !existing;
    const isPageChange = isNewSession || existing.path !== reqPath || eventType === 'page_view';
    const shortId = crypto.createHash('md5').update(sessionId).digest('hex').slice(0, 4).toUpperCase();
    const location = inferLocation(req, timezone);

    state.sessions[sessionId] = {
      sessionId,
      shortId,
      visitorId,
      path: reqPath,
      title: title || 'Storefront',
      portal,
      deviceType: device,
      browserOs: detectBrowserOs(ua),
      source: existing?.source || source,
      location,
      cartCount,
      isCheckout,
      isAuthenticated,
      firstSeen: existing?.firstSeen || nowSec,
      lastSeen: nowSec,
    };

    const activeNow = Object.keys(state.sessions).length;
    const todayKey = toIstDate(nowSec);
    const minuteKey = toIstMinuteKey(nowSec);

    if (!state.dailyStats[todayKey]) {
      state.dailyStats[todayKey] = { visitorHashes: [], pageViews: 0, peakConcurrent: 0, peakTime: null };
    }
    const day = state.dailyStats[todayKey];
    const vHash = crypto.createHash('sha1').update(visitorId || sessionId).digest('hex').slice(0, 12);
    if (!day.visitorHashes.includes(vHash) && day.visitorHashes.length < 25000) {
      day.visitorHashes.push(vHash);
    }
    if (isPageChange) {
      day.pageViews = Number(day.pageViews || 0) + 1;
    }
    if (activeNow >= Number(day.peakConcurrent || 0)) {
      day.peakConcurrent = activeNow;
      day.peakTime = new Date(nowSec * 1000).toISOString();
    }

    const dayKeys = Object.keys(state.dailyStats).sort();
    if (dayKeys.length > 7) {
      for (const k of dayKeys.slice(0, dayKeys.length - 7)) delete state.dailyStats[k];
    }

    if (!state.minuteBuckets[minuteKey]) {
      state.minuteBuckets[minuteKey] = { minuteKey, label: minuteKey.slice(11, 16), pageViews: 0, sessionHashes: [] };
    }
    if (isPageChange) state.minuteBuckets[minuteKey].pageViews += 1;
    if (!state.minuteBuckets[minuteKey].sessionHashes.includes(sessionId)) {
      state.minuteBuckets[minuteKey].sessionHashes.push(sessionId);
    }
    const mKeys = Object.keys(state.minuteBuckets).sort();
    if (mKeys.length > 20) {
      for (const k of mKeys.slice(0, mKeys.length - 20)) delete state.minuteBuckets[k];
    }

    if (isPageChange || isCheckout) {
      state.recentEvents.unshift({
        id: `evt_${nowSec}_${Math.floor(Math.random() * 900 + 100)}`,
        shortId,
        action: isCheckout ? 'Started Checkout' : isNewSession ? 'Landed on' : 'Viewing',
        path: reqPath,
        title: title || reqPath,
        portal,
        deviceType: device,
        location,
        timestamp: new Date(nowSec * 1000).toISOString(),
      });
      state.recentEvents = state.recentEvents.slice(0, 25);
    }

    writeState(state);
    return res.json({ success: true, activeVisitors: activeNow });
  }

  if (req.method === 'GET' && action === 'snapshot') {
    if (!isAdminAuthorized(req)) {
      return res.status(401).json({
        success: false,
        error: 'Unauthorized: Admin authorization required for live traffic analytics.',
      });
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const state = readState();
    const beforeCount = Object.keys(state.sessions).length;
    pruneSessions(state, nowSec);
    if (Object.keys(state.sessions).length !== beforeCount) {
      writeState(state);
    }

    const sessions = Object.values(state.sessions).sort((a, b) => Number(b.lastSeen || 0) - Number(a.lastSeen || 0));
    let activeLast60s = 0;
    let activeCarts = 0;
    let activeCheckouts = 0;

    const deviceBreakdown = { Desktop: 0, Mobile: 0, Tablet: 0 };
    const portalBreakdown = { B2C: 0, B2B: 0, 'E-Books': 0, 'Offline ERP': 0, Support: 0 };
    const sourcesMap = {};
    const pagesMap = {};
    const locationsMap = {};

    const activeSessions = [];
    for (const s of sessions) {
      const secAgo = Math.max(0, nowSec - Number(s.lastSeen || nowSec));
      if (secAgo <= 60) activeLast60s++;
      if (Number(s.cartCount || 0) > 0) activeCarts++;
      if (s.isCheckout) activeCheckouts++;

      const dev = s.deviceType || 'Desktop';
      deviceBreakdown[dev] = (deviceBreakdown[dev] || 0) + 1;

      const portal = s.portal || 'B2C';
      portalBreakdown[portal] = (portalBreakdown[portal] || 0) + 1;

      const src = s.source || 'Direct';
      sourcesMap[src] = (sourcesMap[src] || 0) + 1;

      const loc = s.location || 'India (IST)';
      locationsMap[loc] = (locationsMap[loc] || 0) + 1;

      const pPath = s.path || '/';
      if (!pagesMap[pPath]) {
        pagesMap[pPath] = { path: pPath, title: s.title || pPath, portal, count: 0 };
      }
      pagesMap[pPath].count += 1;

      if (activeSessions.length < 100) {
        activeSessions.push({
          shortId: s.shortId,
          path: pPath,
          title: s.title || 'Storefront',
          portal,
          deviceType: dev,
          browserOs: s.browserOs || 'Browser',
          source: src,
          location: loc,
          cartCount: Number(s.cartCount || 0),
          isCheckout: Boolean(s.isCheckout),
          isAuthenticated: Boolean(s.isAuthenticated),
          secondsAgo: secAgo,
          durationSeconds: Math.max(1, Number(s.lastSeen || nowSec) - Number(s.firstSeen || nowSec)),
        });
      }
    }

    const topActivePages = Object.values(pagesMap).sort((a, b) => b.count - a.count).slice(0, 10);
    const trafficSources = Object.entries(sourcesMap)
      .sort((a, b) => b[1] - a[1])
      .map(([source, count]) => ({ source, count }));
    const topLocations = Object.entries(locationsMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([location, count]) => ({ location, count }));

    const minuteActivity = [];
    for (let i = 14; i >= 0; i--) {
      const mk = toIstMinuteKey(nowSec - i * 60);
      const b = state.minuteBuckets[mk];
      minuteActivity.push({
        label: mk.slice(11, 16),
        pageViews: b ? Number(b.pageViews || 0) : 0,
        visitors: b ? (b.sessionHashes || []).length : 0,
      });
    }

    const todayKey = toIstDate(nowSec);
    const dayStats = state.dailyStats[todayKey] || {};
    const visitorsRightNow = sessions.length;

    let todayOrders = 0;
    let todayRevenue = 0;
    const excluded = new Set(['cancelled', 'rejected', 'failed', 'refunded']);

    for (const o of readCollection('b2c_orders')) {
      const st = String(o?.orderStatus || o?.status || '').trim().toLowerCase();
      if (excluded.has(st)) continue;
      const ts = Date.parse(o?.createdAt || o?.date || '');
      if (!isNaN(ts) && toIstDate(Math.floor(ts / 1000)) === todayKey) {
        todayOrders++;
        todayRevenue += Number(o?.total || 0);
      }
    }
    for (const o of readCollection('b2b_orders')) {
      const st = String(o?.orderStatus || o?.status || '').trim().toLowerCase();
      if (excluded.has(st)) continue;
      const ts = Date.parse(o?.createdAt || o?.date || '');
      if (!isNaN(ts) && toIstDate(Math.floor(ts / 1000)) === todayKey) {
        todayOrders++;
        todayRevenue += Number(o?.total || 0);
      }
    }
    for (const o of readCollection('ebook_orders')) {
      if (String(o?.paymentStatus || '').toLowerCase() !== 'paid') continue;
      const ts = Date.parse(o?.paidAt || o?.createdAt || '');
      if (!isNaN(ts) && toIstDate(Math.floor(ts / 1000)) === todayKey) {
        todayOrders++;
        todayRevenue += Number(o?.grandTotal || 0);
      }
    }

    return res.json({
      success: true,
      activeWindowSeconds: ACTIVE_WINDOW_SEC,
      visitorsRightNow,
      activeLast60s,
      activeCarts,
      activeCheckouts,
      todayDateIst: todayKey,
      todayUniqueVisitors: Array.isArray(dayStats.visitorHashes) ? dayStats.visitorHashes.length : 0,
      todayPageViews: Number(dayStats.pageViews || 0),
      todayPeakVisitors: Math.max(visitorsRightNow, Number(dayStats.peakConcurrent || 0)),
      todayPeakTime: dayStats.peakTime || null,
      todayOrders,
      todayRevenue: Number(todayRevenue.toFixed(2)),
      topActivePages,
      deviceBreakdown,
      portalBreakdown,
      trafficSources,
      topLocations,
      minuteActivity,
      activeSessions,
      recentEvents: (state.recentEvents || []).slice(0, 15),
      serverTimestamp: new Date(nowSec * 1000).toISOString(),
    });
  }

  return res.status(400).json({ success: false, error: 'Invalid or unsupported action' });
};

liveTrafficRouter.all('/', handleAction);
liveTrafficRouter.all('/:action', handleAction);
