/**
 * KOGNITI MINDS PRIVATE LIMITED — Multi-Tenant Business ERP API Router
 * Mirrors api/erp.php 1:1 for Node.js/Express and regression test suites.
 */

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { persistentStore } from '../storage/persistentStore.js';
import {
  erpStore,
  ALL_ERP_MODULES,
  ROLE_PERMISSION_PRESETS,
  resolveStateCode,
} from '../storage/erpStore.js';

export const erpRouter = express.Router();

// Simple in-memory sliding-window rate limiter
const rateBuckets = new Map();
const checkRateLimit = (ip, max = 160, windowMs = 60000) => {
  const now = Date.now();
  const key = ip || 'unknown';
  let bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
  }
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  return bucket.count <= max;
};

erpRouter.use((req, res, next) => {
  if (!checkRateLimit(req.ip, 240, 60000)) {
    return res.status(429).json({ success: false, error: 'Too many ERP requests. Please wait a minute.' });
  }
  next();
});

const sanitizeId = (v) => String(v || '').replace(/[^a-zA-Z0-9_-]/g, '');
const newId = (prefix) => `${prefix}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const isAdminAuthorized = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
  if (auth.includes('admin') || auth.includes('super_admin') || role === 'admin' || role === 'super_admin') {
    const email = String(req.headers['x-erp-user-email'] || req.query.admin_email || '').trim().toLowerCase();
    const admins = persistentStore.getAll('admin_users') || [];
    if (email) {
      const found = admins.find((a) => String(a.email || '').toLowerCase() === email && a.status === 'approved');
      if (found) return true;
    }
    return role === 'super_admin' || role === 'admin' || auth.includes('super_admin') || auth.includes('admin');
  }
  return false;
};

/**
 * Resolves the authenticated actor from headers/query against verified platform registries
 * (B2C users, B2B businesses, Admin users, or active/invited Store Memberships).
 */
const resolveActor = (req) => {
  const rawEmail =
    req.headers['x-erp-user-email'] ||
    req.body?.actorEmail ||
    req.query?.actorEmail ||
    '';
  const email = String(rawEmail).trim().toLowerCase();
  const userId = String(req.headers['x-erp-user-id'] || req.body?.actorUserId || req.query?.actorUserId || '').trim();
  const isAdmin = isAdminAuthorized(req);

  if (!email && !isAdmin) return null;

  const b2cUsers = persistentStore.getAll('b2c_users') || [];
  const b2bBiz = persistentStore.getAll('b2b_businesses') || [];
  const adminUsers = persistentStore.getAll('admin_users') || [];
  const erpUsers = erpStore.getErpUsers();
  const memberships = erpStore.getMemberships();

  const erpU = erpUsers.find((u) => String(u.email || '').toLowerCase() === email);
  const b2c = b2cUsers.find((u) => String(u.email || '').toLowerCase() === email);
  const b2b = b2bBiz.find((b) => String(b.businessEmail || b.email || '').toLowerCase() === email);
  const adm = adminUsers.find((a) => String(a.email || '').toLowerCase() === email);
  const member = memberships.find((m) => String(m.email || '').toLowerCase() === email);

  const verifiedExists = Boolean(erpU || b2c || b2b || adm || member || isAdmin);
  if (!verifiedExists && !userId) return null;

  return {
    userId: userId || erpU?.id || b2c?.id || b2b?.id || adm?.id || member?.user_id || email,
    email: email || adm?.email || 'admin@kognitiminds.com',
    name: erpU?.full_name || b2c?.name || b2b?.contactPerson || b2b?.ownerName || b2b?.companyName || adm?.name || member?.full_name || email,
    isAdmin,
  };
};

/**
 * Strict multi-tenant authorization check on every store-level request.
 * Prevents cross-store access, enforces store approval status, plan module toggle,
 * and role-based permissions.
 */
const authorizeStoreAccess = (req, res, moduleKey, action = 'view') => {
  const actor = resolveActor(req);
  if (!actor) {
    res.status(401).json({ success: false, error: 'Authentication required to access Offline Store ERP.' });
    return null;
  }

  const storeId = sanitizeId(req.headers['x-store-id'] || req.query.storeId || req.body?.store_id || req.body?.storeId);
  if (!storeId) {
    res.status(400).json({ success: false, error: 'Missing storeId for tenant isolation.' });
    return null;
  }

  const stores = erpStore.getStores();
  const store = stores.find((s) => s.store_id === storeId);
  if (!store) {
    res.status(404).json({ success: false, error: 'Offline store not found.' });
    return null;
  }

  const memberships = erpStore.getMemberships();
  // Auto-activate pending invite for matching authenticated user email
  let mutatedInvite = false;
  for (const m of memberships) {
    if (
      m.store_id === storeId &&
      m.email.toLowerCase() === actor.email.toLowerCase() &&
      m.status === 'invited'
    ) {
      m.status = 'active';
      m.accepted_at = new Date().toISOString();
      if (!m.user_id || m.user_id.startsWith('pending_')) m.user_id = actor.userId;
      mutatedInvite = true;
    }
  }
  if (mutatedInvite) erpStore.saveMemberships(memberships);

  const membership = memberships.find(
    (m) => m.store_id === storeId && m.email.toLowerCase() === actor.email.toLowerCase() && m.status === 'active'
  );

  if (!membership) {
    if (actor.isAdmin && action === 'view') {
      // Super admin read-only audited visibility only via admin endpoints; block silent bypass on store writes
      erpStore.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId,
        actor_email: actor.email,
        actor_role: 'super_admin_audit',
        action: `admin.read.${moduleKey}`,
        entity_type: moduleKey,
        summary: `Super Admin read ${moduleKey} data for ${store.business_name}`,
      });
      erpStore.ensureTenantInitialized(store);
      return { actor, store, membership: { role_key: 'super_admin', permissions: ROLE_PERMISSION_PRESETS.owner.permissions } };
    }
    res.status(403).json({
      success: false,
      error: 'Tenant Access Denied: You are not an active member of this store.',
    });
    return null;
  }

  if (store.status !== 'approved') {
    res.status(403).json({
      success: false,
      error: `ERP access locked: Store status is "${store.status}". Store must be approved by Kogniti Minds Admin.`,
      storeStatus: store.status,
    });
    return null;
  }

  // Subscription plan module gate
  const plans = erpStore.getSubscriptions();
  const plan = plans.find((p) => p.id === store.subscription_plan_id) || plans[0];
  const allowedModules = store.enabled_modules || plan?.enabledModules || ALL_ERP_MODULES;
  if (moduleKey && !allowedModules.includes(moduleKey)) {
    res.status(403).json({
      success: false,
      error: `Module "${moduleKey}" is disabled for this store or subscription plan.`,
    });
    return null;
  }

  if (!erpStore.canAccessModule(membership, moduleKey, action)) {
    res.status(403).json({
      success: false,
      error: `Permission denied: Your role (${membership.role_label}) does not allow "${action}" on "${moduleKey}".`,
    });
    return null;
  }

  erpStore.ensureTenantInitialized(store);
  return {
    actor: { ...actor, membershipRole: membership.role_key },
    store,
    membership,
  };
};

// Optional Resend Email Dispatch helper
const sendErpEmail = async ({ to, subject, html }) => {
  try {
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!apiKey || !to) return false;
    const from = process.env.EMAIL_FROM || 'Kogniti Minds ERP <security@kognitiminds.com>';
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html }),
    });
    return resp.ok;
  } catch {
    return false;
  }
};

const escHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const buildStoreDetailsEmailHtml = (store, badgeText, introHtml, adminNote = '') => {
  const addr = [store.address, store.city, store.district, `${store.state || ''} (${store.state_code || ''}) - ${store.pincode || ''}`]
    .filter(Boolean)
    .join(', ');
  const noteBlock = adminNote
    ? `<div style="margin:14px 0;padding:10px 12px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;color:#92400E;"><strong>Admin Note:</strong> ${escHtml(adminNote)}</div>`
    : '';
  return `<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;color:#0F172A;">
    <div style="background:linear-gradient(135deg,#0B2348 0%,#5B2C48 100%);color:#FFFFFF;padding:18px 22px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;opacity:0.9;">KOGNITI MINDS • OFFLINE STORE ERP</div>
      <h2 style="margin:6px 0 0;font-size:19px;">${escHtml(store.business_name || 'Offline Store')}</h2>
      <div style="display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,0.18);font-size:11px;font-weight:700;">${escHtml(badgeText)}</div>
    </div>
    <div style="padding:20px 22px;font-size:14px;line-height:1.55;">
      ${introHtml}
      ${noteBlock}
      <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;border:1px solid #E2E8F0;">
        <tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;width:38%;">Store Code (Compulsory for Staff Login)</td><td style="padding:8px 10px;border:1px solid #E2E8F0;font-family:monospace;font-weight:800;color:#5B2C48;">${escHtml(store.store_code)}</td></tr>
        <tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Store / Business Name</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(store.business_name)}</td></tr>
        <tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Owner Name</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(store.owner_name)}</td></tr>
        <tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Business Email</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(store.owner_email)}</td></tr>
        <tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Mobile Number</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(store.mobile)}</td></tr>
        <tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Category &amp; Type</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(`${store.business_type || ''} • ${store.business_category || ''}`)}</td></tr>
        <tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Address</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(addr)}</td></tr>
        <tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">GSTIN / PAN</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(`${store.gstin || 'Unregistered'} / ${store.pan || 'N/A'}`)}</td></tr>
        <tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Subscription Plan</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">${escHtml(String(store.subscription_plan_id || 'free').toUpperCase())} (1 Owner + Up to 5 Staff)</td></tr>
      </table>
      <p style="margin:14px 0 6px;"><strong>Store Admin &amp; Staff Login Portal:</strong> <a href="https://www.kognitiminds.com/offline-stores">https://www.kognitiminds.com/offline-stores</a><br/><strong>Store ERP Dashboard:</strong> <a href="https://www.kognitiminds.com/store-dashboard">https://www.kognitiminds.com/store-dashboard</a></p>
      <p style="font-size:12px;color:#64748B;margin:14px 0 0;">This is an automated confirmation from Kogniti Minds Private Limited. Support: support@kognitiminds.com</p>
    </div></div>`;
};

// Pure zero-dependency PDF 1.4 Generator for ERP Documents (Invoices, Quotes, Challans, Credit Notes, Receipts, Reports)
const escapePdfText = (s) =>
  String(s || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const generateErpPdfBuffer = (lines) => {
  const safeLines = (lines || []).slice(0, 56);
  let stream = 'BT\n';
  let y = 795;
  safeLines.forEach((ln, i) => {
    const size = i === 0 ? 14 : i <= 2 ? 10 : 8.5;
    stream += `/F1 ${size} Tf\n`;
    stream += `1 0 0 1 40 ${y} Tm\n(${escapePdfText(ln)}) Tj\n`;
    y -= i === 0 ? 18 : 13;
  });
  stream += 'ET';

  const objects = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  objects.push('3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push(`5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`);

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
};

const toCsv = (headers, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
};

const toExcelHtml = (title, headers, rows) => {
  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body><h3>${esc(title)}</h3><table border="1"><thead><tr>${headers
    .map((h) => `<th>${esc(h)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></body></html>`;
};

const hashPassword = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
};

const verifyPassword = (pw, stored) => {
  if (!stored || typeof stored !== 'string') return false;
  if (stored.startsWith('scrypt:')) {
    const [, salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    const derived = crypto.scryptSync(String(pw), salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(derived, 'hex'), Buffer.from(hash, 'hex'));
  }
  return false;
};

const sanitizeMember = (m) => {
  const { password_hash, ...rest } = m;
  return { ...rest, hasPassword: Boolean(password_hash) };
};

// --- 1. Session & Public Reference Endpoints ---
erpRouter.get('/roles', (_req, res) => {
  res.json({ success: true, roles: ROLE_PERMISSION_PRESETS, modules: ALL_ERP_MODULES });
});

erpRouter.get('/plans', (_req, res) => {
  res.json({ success: true, plans: erpStore.getSubscriptions().filter((p) => p.isActive) });
});

// Isolated Offline Store ERP Authentication (Owner & Staff — Separate from Website Customer & Website Admin)
erpRouter.post('/auth/owner-register', async (req, res) => {
  const b = req.body || {};
  const fullName = String(b.full_name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const mobile = String(b.mobile || '').trim();
  const password = String(b.password || '');
  if (!fullName || !email || !email.includes('@')) {
    return res.status(400).json({ success: false, error: 'Valid full name and business email are required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
  }
  try {
    const userRec = await erpStore.withLock('platform_erp_users', async () => {
      const users = erpStore.getErpUsers();
      if (users.some((u) => String(u.email || '').toLowerCase() === email)) {
        throw new Error('An Offline Store Owner account with this email already exists. Please Sign In.');
      }
      const rec = {
        id: newId('erp_usr'),
        full_name: fullName,
        email,
        mobile,
        password_hash: hashPassword(password),
        auth_provider: 'password',
        account_type: 'owner',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      users.push(rec);
      erpStore.saveErpUsers(users);
      return rec;
    });
    const token = `erp_tok_${crypto.randomBytes(16).toString('hex')}`;
    erpStore.appendAuditLog({
      store_id: 'platform',
      actor_id: userRec.id,
      actor_email: email,
      actor_role: 'store_owner',
      action: 'erp_auth.owner_register',
      entity_type: 'erp_user',
      summary: `Store Owner ERP account registered (${email})`,
    });
    const emailSent = await sendErpEmail({
      to: email,
      subject: 'Welcome to Kogniti Minds Offline Store ERP — Store Owner Account Created',
      html: `<p>Dear <strong>${escHtml(fullName)}</strong>,</p><p>Your dedicated Offline Store ERP Owner Account (<strong>${escHtml(email)}</strong>) is ready. Complete your Store KYC at <a href="https://www.kognitiminds.com/offline-stores">https://www.kognitiminds.com/offline-stores</a>.</p>`,
    });
    return res.status(201).json({
      success: true,
      emailSent,
      erpSession: {
        userId: userRec.id,
        email: userRec.email,
        full_name: userRec.full_name,
        mobile: userRec.mobile,
        accountType: 'owner',
        token,
        loggedInAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return res.status(409).json({ success: false, error: err.message });
  }
});

erpRouter.post('/auth/owner-login', (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  if (!email || !password) return res.status(400).json({ success: false, error: 'Email and password are required.' });
  const users = erpStore.getErpUsers();
  const found = users.find((u) => String(u.email || '').toLowerCase() === email);
  if (!found) {
    return res.status(401).json({
      success: false,
      error: 'No Store Admin / Owner ERP account found for this email. Please Register Store Account or use Staff Login.',
    });
  }
  if (!verifyPassword(password, found.password_hash)) {
    return res.status(401).json({ success: false, error: 'Incorrect password for Store Owner ERP account.' });
  }
  const token = `erp_tok_${crypto.randomBytes(16).toString('hex')}`;
  return res.json({
    success: true,
    erpSession: {
      userId: found.id,
      email: found.email,
      full_name: found.full_name || email,
      mobile: found.mobile || '',
      accountType: 'owner',
      token,
      loggedInAt: new Date().toISOString(),
    },
  });
});

erpRouter.post('/auth/google-login', async (req, res) => {
  const b = req.body || {};
  const email = String(b.email || '').trim().toLowerCase();
  const fullName = String(b.full_name || email.split('@')[0] || 'Store Owner').trim();
  const fbUid = String(b.firebaseUid || '').trim();
  if (!email || !email.includes('@')) {
    return res.status(400).json({ success: false, error: 'Valid Google email is required.' });
  }
  const userRec = await erpStore.withLock('platform_erp_users', async () => {
    const users = erpStore.getErpUsers();
    const existing = users.find((u) => String(u.email || '').toLowerCase() === email);
    if (existing) {
      if (fbUid) existing.firebase_uid = fbUid;
      existing.updated_at = new Date().toISOString();
      erpStore.saveErpUsers(users);
      return existing;
    }
    const rec = {
      id: newId('erp_usr'),
      full_name: fullName,
      email,
      mobile: '',
      firebase_uid: fbUid,
      auth_provider: 'google',
      account_type: 'owner',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    users.push(rec);
    erpStore.saveErpUsers(users);
    return rec;
  });
  const token = `erp_tok_${crypto.randomBytes(16).toString('hex')}`;
  return res.json({
    success: true,
    erpSession: {
      userId: userRec.id,
      email: userRec.email,
      full_name: userRec.full_name,
      mobile: userRec.mobile || '',
      accountType: 'owner',
      token,
      loggedInAt: new Date().toISOString(),
    },
  });
});

erpRouter.post('/auth/staff-login', async (req, res) => {
  const b = req.body || {};
  const identifier = String(b.identifier || b.email || '').trim();
  const password = String(b.password || '');
  const storeCode = String(b.store_code || '').trim().toUpperCase();
  if (!storeCode) {
    return res.status(400).json({ success: false, error: 'Store Code is compulsory for Staff Login.' });
  }
  if (!identifier || !password) {
    return res.status(400).json({ success: false, error: 'Store Code, Staff Email/Mobile, and Password are required.' });
  }
  const idLower = identifier.toLowerCase();
  const idDigits = identifier.replace(/\D/g, '');
  const stores = erpStore.getStores();
  const storeById = new Map(stores.map((s) => [s.store_id, s]));
  const memberships = erpStore.getMemberships();

  let matched = null;
  let matchedStore = null;
  for (const m of memberships) {
    if (m.role_key === 'owner' || m.status === 'deactivated') continue;
    const st = storeById.get(m.store_id);
    if (!st) continue;
    if (storeCode && String(st.store_code || '').toUpperCase() !== storeCode) continue;
    const mEmail = String(m.email || '').trim().toLowerCase();
    const mMobile = String(m.mobile || '').replace(/\D/g, '');
    const isMatch =
      (mEmail && mEmail === idLower) ||
      (idDigits.length >= 8 && mMobile && mMobile.slice(-10) === idDigits.slice(-10));
    if (isMatch) {
      matched = m;
      matchedStore = st;
      break;
    }
  }

  if (!matched || !matchedStore) {
    return res.status(401).json({
      success: false,
      error: `No active Store Staff account found${storeCode ? ` for Store Code ${storeCode}` : ''}.`,
    });
  }
  if (matchedStore.status !== 'approved') {
    return res.status(403).json({
      success: false,
      error: `Store "${matchedStore.business_name}" is currently "${matchedStore.status}". Staff login activates once Store is approved.`,
    });
  }
  if (!matched.password_hash) {
    return res.status(403).json({
      success: false,
      needsPasswordSetup: true,
      error: 'First-time Staff Login: Please set your Staff Password using your Store Code & Email under "First-Time Staff Password Setup".',
    });
  }
  if (!verifyPassword(password, matched.password_hash)) {
    return res.status(401).json({
      success: false,
      error: 'Incorrect Staff Password. Ask your Store Owner to reset your password in Team Management.',
    });
  }

  let staffUid = matched.user_id && !matched.user_id.startsWith('pending_') ? matched.user_id : '';
  await erpStore.withLock('platform_memberships', async () => {
    const all = erpStore.getMemberships();
    const row = all.find((x) => x.id === matched.id);
    if (row) {
      if (row.status === 'invited') {
        row.status = 'active';
        row.accepted_at = new Date().toISOString();
      }
      if (!row.user_id || row.user_id.startsWith('pending_')) {
        row.user_id = `staff_${crypto.randomBytes(4).toString('hex')}`;
      }
      staffUid = row.user_id;
      row.last_login_at = new Date().toISOString();
      erpStore.saveMemberships(all);
    }
  });

  const token = `erp_staff_${crypto.randomBytes(16).toString('hex')}`;
  return res.json({
    success: true,
    erpSession: {
      userId: staffUid || matched.id,
      email: matched.email,
      full_name: matched.full_name,
      mobile: matched.mobile || '',
      accountType: 'staff',
      storeId: matchedStore.store_id,
      storeCode: matchedStore.store_code,
      storeName: matchedStore.business_name,
      roleKey: matched.role_key,
      roleLabel: matched.role_label,
      token,
      loggedInAt: new Date().toISOString(),
    },
  });
});

erpRouter.post('/auth/staff-activate', async (req, res) => {
  const b = req.body || {};
  const storeCode = String(b.store_code || '').trim().toUpperCase();
  const identifier = String(b.identifier || b.email || '').trim();
  const newPassword = String(b.new_password || '');
  if (!storeCode || !identifier) {
    return res.status(400).json({ success: false, error: 'Store Code and Staff Email/Mobile are required.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, error: 'New Staff Password must be at least 6 characters.' });
  }
  const targetStore = erpStore.getStores().find((s) => String(s.store_code || '').toUpperCase() === storeCode);
  if (!targetStore) return res.status(404).json({ success: false, error: `Store Code ${storeCode} not found.` });
  if (targetStore.status !== 'approved') return res.status(403).json({ success: false, error: 'Store is not approved yet.' });

  const idLower = identifier.toLowerCase();
  const idDigits = identifier.replace(/\D/g, '');
  try {
    const activated = await erpStore.withLock('platform_memberships', async () => {
      const all = erpStore.getMemberships();
      const row = all.find((m) => {
        if (m.store_id !== targetStore.store_id || m.role_key === 'owner' || m.status === 'deactivated') return false;
        const mEmail = String(m.email || '').trim().toLowerCase();
        const mMobile = String(m.mobile || '').replace(/\D/g, '');
        return (mEmail && mEmail === idLower) || (idDigits.length >= 8 && mMobile && mMobile.slice(-10) === idDigits.slice(-10));
      });
      if (!row) return null;
      if (row.password_hash && !row.needs_password_setup) {
        throw new Error('Password already configured for this Staff account. Please sign in or ask Store Owner to reset password.');
      }
      row.password_hash = hashPassword(newPassword);
      row.needs_password_setup = false;
      row.status = 'active';
      row.accepted_at = row.accepted_at || new Date().toISOString();
      if (!row.user_id || row.user_id.startsWith('pending_')) {
        row.user_id = `staff_${crypto.randomBytes(4).toString('hex')}`;
      }
      erpStore.saveMemberships(all);
      return row;
    });
    if (!activated) return res.status(404).json({ success: false, error: 'No invited Staff Member found with that email/mobile in this store.' });
    const token = `erp_staff_${crypto.randomBytes(16).toString('hex')}`;
    return res.json({
      success: true,
      erpSession: {
        userId: activated.user_id,
        email: activated.email,
        full_name: activated.full_name,
        mobile: activated.mobile || '',
        accountType: 'staff',
        storeId: targetStore.store_id,
        storeCode: targetStore.store_code,
        storeName: targetStore.business_name,
        roleKey: activated.role_key,
        roleLabel: activated.role_label,
        token,
        loggedInAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return res.status(409).json({ success: false, error: err.message });
  }
});

erpRouter.get('/session', (req, res) => {
  const actor = resolveActor(req);
  if (!actor) return res.json({ success: true, authenticated: false, stores: [], memberships: [], notifications: [] });

  const stores = erpStore.getStores();
  const apps = erpStore.getApplications();
  const docs = erpStore.getDocuments();
  const memberships = erpStore.getMemberships();

  let changed = false;
  for (const m of memberships) {
    if (m.email.toLowerCase() === actor.email.toLowerCase() && m.status === 'invited') {
      m.status = 'active';
      m.accepted_at = new Date().toISOString();
      if (!m.user_id || m.user_id.startsWith('pending_')) m.user_id = actor.userId;
      changed = true;
    }
  }
  if (changed) erpStore.saveMemberships(memberships);

  const myMemberships = memberships.filter(
    (m) => m.email.toLowerCase() === actor.email.toLowerCase() && m.status === 'active'
  );
  const myStoreIds = new Set(myMemberships.map((m) => m.store_id));

  const myStores = stores
    .filter((s) => myStoreIds.has(s.store_id) || s.owner_email.toLowerCase() === actor.email.toLowerCase())
    .map((s) => {
      const mem = myMemberships.find((m) => m.store_id === s.store_id);
      const app = apps.find((a) => a.store_id === s.store_id);
      const storeDocs = docs.filter((d) => d.store_id === s.store_id).map(({ storage_filename, ...safe }) => safe);
      return {
        ...s,
        myRoleKey: mem?.role_key || (s.owner_email.toLowerCase() === actor.email.toLowerCase() ? 'owner' : 'custom'),
        myRoleLabel: mem?.role_label || 'Store Member',
        myPermissions: mem?.permissions || ROLE_PERMISSION_PRESETS.owner.permissions,
        application: app || null,
        documents: storeDocs,
      };
    });

  const notifications = erpStore
    .getNotifications()
    .filter(
      (n) =>
        (n.recipient_email && n.recipient_email.toLowerCase() === actor.email.toLowerCase()) ||
        (n.store_id && myStoreIds.has(n.store_id))
    )
    .slice(0, 60);

  res.json({
    success: true,
    authenticated: true,
    actor,
    stores: myStores,
    notifications,
    plans: erpStore.getSubscriptions(),
  });
});

// --- 2. Offline Store Application & Resubmission ---
erpRouter.post('/stores/apply', async (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!actor) {
      return res.status(401).json({ success: false, error: 'Please sign in before creating an Offline Store.' });
    }

    const b = req.body || {};
    const required = ['business_name', 'owner_name', 'owner_email', 'mobile', 'address', 'state', 'district', 'city', 'pincode', 'business_category', 'business_type'];
    for (const f of required) {
      if (!String(b[f] || '').trim()) {
        return res.status(400).json({ success: false, error: `Missing required field: ${f.replace(/_/g, ' ')}` });
      }
    }

    const result = await erpStore.withLock('platform_stores', async () => {
      const stores = erpStore.getStores();
      const apps = erpStore.getApplications();
      const memberships = erpStore.getMemberships();
      const plans = erpStore.getSubscriptions();
      const defaultPlan = plans.find((p) => p.id === (b.subscription_plan_id || 'free')) || plans[0];

      // Check per-user store creation limit from subscription plan
      const existingOwned = stores.filter((s) => s.owner_email.toLowerCase() === actor.email.toLowerCase());
      if (defaultPlan?.maxStoresPerUser > 0 && existingOwned.length >= defaultPlan.maxStoresPerUser) {
        throw new Error(`Maximum store limit (${defaultPlan.maxStoresPerUser}) reached for plan "${defaultPlan.name}".`);
      }

      const storeId = `str_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const storeCode = `KM-STR-${String(stores.length + 101)}`;
      const nowIso = new Date().toISOString();
      const stateCode = resolveStateCode(b.state, b.state_code);

      // Save private documents cleanly
      const uploadedDocs = [];
      let logoDocId = '';
      if (Array.isArray(b.documents)) {
        for (const d of b.documents) {
          if (!d?.base64) continue;
          const savedDoc = erpStore.savePrivateDocument(
            storeId,
            {
              application_id: `app_${storeId}`,
              doc_type: d.doc_type,
              label: d.label || d.doc_type,
              original_filename: d.original_filename || `${d.doc_type}.pdf`,
              mime_type: d.mime_type || 'application/pdf',
              uploaded_by: actor.email,
            },
            d.base64
          );
          uploadedDocs.push(savedDoc);
          if (d.doc_type === 'store_logo') logoDocId = savedDoc.id;
        }
      }

      const newStore = {
        store_id: storeId,
        store_code: storeCode,
        owner_user_id: actor.userId,
        owner_name: String(b.owner_name).trim(),
        owner_email: String(b.owner_email || actor.email).trim().toLowerCase(),
        mobile: String(b.mobile).trim(),
        business_name: String(b.business_name).trim(),
        business_category: String(b.business_category).trim(),
        business_type: b.business_type,
        address: String(b.address).trim(),
        state: String(b.state).trim(),
        state_code: stateCode,
        district: String(b.district).trim(),
        city: String(b.city).trim(),
        pincode: String(b.pincode).trim(),
        gstin: String(b.gstin || '').trim().toUpperCase(),
        pan: String(b.pan || '').trim().toUpperCase(),
        logo_doc_id: logoDocId,
        logo_url: logoDocId ? `/api/erp/document?docId=${logoDocId}&storeId=${storeId}` : '',
        description: String(b.description || '').trim(),
        status: 'pending',
        subscription_plan_id: defaultPlan?.id || 'free',
        enabled_modules: [...(defaultPlan?.enabledModules || ALL_ERP_MODULES)],
        created_at: nowIso,
        updated_at: nowIso,
      };

      const appId = `app_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;
      const newApp = {
        id: appId,
        store_id: storeId,
        applicant_user_id: actor.userId,
        applicant_email: actor.email,
        status: 'pending',
        submitted_snapshot: { ...newStore },
        document_ids: uploadedDocs.map((d) => d.id),
        resubmission_count: 0,
        history: [
          { status: 'pending', actor: actor.email, note: 'Initial application submitted', timestamp: nowIso },
        ],
        created_at: nowIso,
        updated_at: nowIso,
      };

      const ownerMembership = {
        id: `mem_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
        store_id: storeId,
        user_id: actor.userId,
        full_name: newStore.owner_name,
        email: actor.email,
        mobile: newStore.mobile,
        role_key: 'owner',
        role_label: 'Store Owner (Full Access)',
        permissions: ROLE_PERMISSION_PRESETS.owner.permissions,
        status: 'active',
        invited_by: actor.email,
        invited_at: nowIso,
        accepted_at: nowIso,
      };

      stores.unshift(newStore);
      apps.unshift(newApp);
      memberships.push(ownerMembership);

      erpStore.saveStores(stores);
      erpStore.saveApplications(apps);
      erpStore.saveMemberships(memberships);

      erpStore.addNotification({
        store_id: storeId,
        recipient_email: actor.email,
        recipient_scope: 'store',
        event_type: 'store_application_submitted',
        title: 'Offline Store Application Submitted',
        message: `Your application for "${newStore.business_name}" (${storeCode}) is Pending Admin Approval.`,
      });
      erpStore.addNotification({
        store_id: storeId,
        recipient_email: 'support@kognitiminds.com',
        recipient_scope: 'admin',
        event_type: 'store_application_submitted',
        title: `New Store Application: ${newStore.business_name}`,
        message: `${newStore.owner_name} (${actor.email}) applied to register an offline store in ${newStore.city}, ${newStore.state}.`,
      });
      erpStore.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId,
        actor_email: actor.email,
        actor_role: 'applicant',
        action: 'store.apply',
        entity_type: 'store_application',
        entity_id: appId,
        summary: `Submitted Offline Store application for ${newStore.business_name} (${storeCode})`,
      });

      return { store: newStore, application: newApp };
    });

    const applyHtml = buildStoreDetailsEmailHtml(
      result.store,
      'REGISTRATION SUBMITTED — PENDING ADMIN APPROVAL',
      `<p>Dear <strong>${escHtml(result.store.owner_name)}</strong>,</p><p>Thank you for registering your Offline Store on <strong>Kogniti Minds</strong>. Your application is currently <strong>Pending Admin Approval</strong>. Keep your compulsory <strong>Store Code</strong> safe for Staff Login.</p>`
    );
    const emailSent = await sendErpEmail({
      to: result.store.owner_email,
      subject: `Store Registration Received (${result.store.store_code}) — ${result.store.business_name}`,
      html: applyHtml,
    });
    if (actor.email.toLowerCase() !== String(result.store.owner_email || '').toLowerCase()) {
      sendErpEmail({
        to: actor.email,
        subject: `Store Registration Received (${result.store.store_code}) — ${result.store.business_name}`,
        html: applyHtml,
      });
    }
    sendErpEmail({
      to: 'support@kognitiminds.com',
      subject: `New Offline Store Registration Pending Approval: ${result.store.business_name} (${result.store.store_code})`,
      html: applyHtml,
    });

    res.status(201).json({ success: true, emailSent, ...result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

erpRouter.post('/stores/resubmit', async (req, res) => {
  try {
    const actor = resolveActor(req);
    if (!actor) return res.status(401).json({ success: false, error: 'Authentication required.' });

    const b = req.body || {};
    const storeId = sanitizeId(b.store_id);
    if (!storeId) return res.status(400).json({ success: false, error: 'store_id required.' });

    const out = await erpStore.withLock('platform_stores', async () => {
      const stores = erpStore.getStores();
      const apps = erpStore.getApplications();
      const store = stores.find((s) => s.store_id === storeId);
      if (!store) throw new Error('Store not found.');
      if (store.owner_email.toLowerCase() !== actor.email.toLowerCase()) {
        throw new Error('Only the store owner may resubmit this application.');
      }
      if (!['rejected', 'additional_info_required', 'pending'].includes(store.status)) {
        throw new Error(`Cannot resubmit store with status "${store.status}".`);
      }

      const nowIso = new Date().toISOString();
      const fields = ['business_name', 'owner_name', 'mobile', 'address', 'state', 'district', 'city', 'pincode', 'business_category', 'business_type', 'gstin', 'pan', 'description'];
      for (const f of fields) {
        if (b[f] !== undefined) store[f] = String(b[f]).trim();
      }
      if (store.state) store.state_code = resolveStateCode(store.state, b.state_code);
      if (store.gstin) store.gstin = store.gstin.toUpperCase();
      if (store.pan) store.pan = store.pan.toUpperCase();

      const app = apps.find((a) => a.store_id === storeId);
      if (Array.isArray(b.documents)) {
        for (const d of b.documents) {
          if (!d?.base64) continue;
          const savedDoc = erpStore.savePrivateDocument(
            storeId,
            {
              application_id: app?.id || '',
              doc_type: d.doc_type,
              label: d.label || d.doc_type,
              original_filename: d.original_filename || `${d.doc_type}.pdf`,
              mime_type: d.mime_type || 'application/pdf',
              uploaded_by: actor.email,
            },
            d.base64
          );
          if (app) app.document_ids.push(savedDoc.id);
          if (d.doc_type === 'store_logo') {
            store.logo_doc_id = savedDoc.id;
            store.logo_url = `/api/erp/document?docId=${savedDoc.id}&storeId=${storeId}`;
          }
        }
      }

      store.status = 'pending';
      store.rejection_reason = '';
      store.additional_info_note = '';
      store.updated_at = nowIso;

      if (app) {
        app.status = 'pending';
        app.resubmission_count = (app.resubmission_count || 0) + 1;
        app.submitted_snapshot = { ...store };
        app.updated_at = nowIso;
        app.history.push({ status: 'pending', actor: actor.email, note: b.resubmission_note || 'Resubmitted updated details', timestamp: nowIso });
      }

      erpStore.saveStores(stores);
      erpStore.saveApplications(apps);

      erpStore.addNotification({
        store_id: storeId,
        recipient_email: 'support@kognitiminds.com',
        recipient_scope: 'admin',
        event_type: 'store_resubmitted',
        title: `Store Application Resubmitted: ${store.business_name}`,
        message: `${store.owner_name} updated and resubmitted ${store.business_name} for approval.`,
      });
      erpStore.appendAuditLog({
        store_id: storeId,
        actor_id: actor.userId,
        actor_email: actor.email,
        actor_role: 'applicant',
        action: 'store.resubmit',
        entity_type: 'store_application',
        entity_id: app?.id || storeId,
        summary: `Resubmitted Offline Store application for ${store.business_name}`,
      });

      return { store, application: app };
    });

    const resubHtml = buildStoreDetailsEmailHtml(
      out.store,
      'APPLICATION RESUBMITTED — UNDER REVIEW',
      `<p>Dear <strong>${escHtml(out.store.owner_name)}</strong>,</p><p>Your updated Offline Store details &amp; KYC documents have been resubmitted and are now <strong>Pending Admin Approval</strong>.</p>`
    );
    const emailSent = await sendErpEmail({
      to: out.store.owner_email,
      subject: `Store Application Resubmitted (${out.store.store_code}) — ${out.store.business_name}`,
      html: resubHtml,
    });

    res.json({ success: true, emailSent, ...out });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Protected Private Document Download / Preview (Membership or Admin verified!)
erpRouter.get('/document', (req, res) => {
  const actor = resolveActor(req);
  const docId = sanitizeId(req.query.docId);
  if (!docId) return res.status(400).json({ success: false, error: 'Missing docId' });

  const loaded = erpStore.readPrivateDocumentFile(docId);
  if (!loaded) return res.status(404).json({ success: false, error: 'Document not found' });

  const { doc, buffer } = loaded;
  const stores = erpStore.getStores();
  const store = stores.find((s) => s.store_id === doc.store_id);
  const isOwner = actor && store && store.owner_email.toLowerCase() === actor.email.toLowerCase();
  const isMember = actor && erpStore.getMembershipForUser(doc.store_id, actor);
  const isAdmin = isAdminAuthorized(req);

  // Store logo can load inside store UI when authenticated user has membership or admin access
  if (!isOwner && !isMember && !isAdmin && doc.doc_type !== 'store_logo') {
    return res.status(403).json({ success: false, error: 'Forbidden: Unauthorized document access across tenant boundary.' });
  }

  res.setHeader('Content-Type', doc.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${doc.original_filename || 'document'}"`);
  res.send(buffer);
});

// --- 3. Tenant-Scoped ERP Operational Modules ---

// A. HOME / DASHBOARD KPIs & Analytics
erpRouter.get('/dashboard', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'dashboard', 'view');
  if (!ctx) return;
  const { store } = ctx;
  const sid = store.store_id;

  const period = String(req.query.period || 'month').toLowerCase(); // day | week | month | quarter | year | all
  const fromDate = String(req.query.from || '');
  const toDate = String(req.query.to || '');

  const now = new Date();
  let startIso = '1970-01-01';
  if (fromDate) {
    startIso = fromDate;
  } else if (period === 'day') {
    startIso = now.toISOString().slice(0, 10);
  } else if (period === 'week') {
    startIso = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  } else if (period === 'month') {
    startIso = `${now.toISOString().slice(0, 7)}-01`;
  } else if (period === 'quarter') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    startIso = new Date(now.getFullYear(), qMonth, 1).toISOString().slice(0, 10);
  } else if (period === 'year') {
    startIso = `${now.getFullYear()}-01-01`;
  }
  const endIso = toDate || '9999-12-31';
  const inRange = (d) => {
    const ds = String(d || '').slice(0, 10);
    return (!ds || (ds >= startIso && ds <= endIso));
  };

  const invoices = erpStore.getTenantTable(sid, 'invoices', []).filter((i) => i.payment_status !== 'cancelled');
  const expenses = erpStore.getTenantTable(sid, 'expenses', []);
  const customers = erpStore.getTenantTable(sid, 'customers', []);
  const products = erpStore.getTenantTable(sid, 'products', []);
  const payments = erpStore.getTenantTable(sid, 'payments', []);
  const creditNotes = erpStore.getTenantTable(sid, 'credit_notes', []);

  const periodInvoices = invoices.filter((i) => inRange(i.invoice_date));
  const periodExpenses = expenses.filter((e) => inRange(e.expense_date));
  const periodCredits = creditNotes.filter((c) => inRange(c.credit_date));

  const totalSales = round2(
    periodInvoices.reduce((s, i) => s + (Number(i.grand_total) || 0), 0) -
      periodCredits.reduce((s, c) => s + (Number(c.grand_total) || 0), 0)
  );
  const totalPurchasesAndExpenses = round2(periodExpenses.reduce((s, e) => s + (Number(e.total_amount) || 0), 0));
  const totalRevenue = round2(
    periodInvoices.reduce((s, i) => s + (Number(i.taxable_value) || 0), 0) -
      periodCredits.reduce((s, c) => s + (Number(c.taxable_value) || 0), 0)
  );
  const outstandingReceivables = round2(invoices.reduce((s, i) => s + (Number(i.balance_due) || 0), 0));
  const outstandingPayables = round2(expenses.filter((e) => e.status === 'payable').reduce((s, e) => s + (Number(e.total_amount) || 0), 0));
  const pendingPaymentsCount = invoices.filter((i) => i.balance_due > 0).length;
  const lowStockProducts = products.filter((p) => p.item_type === 'product' && p.current_stock <= (p.min_stock_alert || 0));

  // Monthly Sales & Expense Graph (last 6 months)
  const monthlyMap = new Map();
  for (let m = 5; m >= 0; m--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, {
      month: key,
      label: dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      sales: 0,
      expenses: 0,
      gstCollected: 0,
    });
  }
  for (const inv of invoices) {
    const k = String(inv.invoice_date || '').slice(0, 7);
    if (monthlyMap.has(k)) {
      const row = monthlyMap.get(k);
      row.sales = round2(row.sales + (Number(inv.grand_total) || 0));
      row.gstCollected = round2(row.gstCollected + (Number(inv.total_gst) || 0));
    }
  }
  for (const exp of expenses) {
    const k = String(exp.expense_date || '').slice(0, 7);
    if (monthlyMap.has(k)) {
      const row = monthlyMap.get(k);
      row.expenses = round2(row.expenses + (Number(exp.total_amount) || 0));
    }
  }

  const recentTransactions = [
    ...invoices.slice(0, 8).map((i) => ({
      id: i.id,
      type: 'Invoice',
      number: i.invoice_number,
      party: i.customer_name,
      date: i.invoice_date,
      amount: i.grand_total,
      status: i.payment_status,
    })),
    ...payments.slice(0, 6).map((p) => ({
      id: p.id,
      type: 'Payment Receipt',
      number: p.receipt_number,
      party: p.customer_name,
      date: p.payment_date,
      amount: p.amount_received,
      status: p.payment_mode,
    })),
    ...expenses.slice(0, 5).map((e) => ({
      id: e.id,
      type: 'Expense',
      number: e.category,
      party: e.vendor_name,
      date: e.expense_date,
      amount: e.total_amount,
      status: e.status,
    })),
  ]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 12);

  const recentActivities = erpStore
    .getAuditLogs()
    .filter((l) => l.store_id === sid)
    .slice(0, 15);

  res.json({
    success: true,
    period,
    kpis: {
      totalSales,
      totalPurchases: totalPurchasesAndExpenses,
      totalRevenue,
      netProfitEstimate: round2(totalRevenue - totalPurchasesAndExpenses),
      outstandingReceivables,
      outstandingPayables,
      totalCustomers: customers.filter((c) => c.status !== 'archived').length,
      totalItems: products.length,
      lowStockCount: lowStockProducts.length,
      totalInvoices: periodInvoices.length,
      pendingPaymentsCount,
    },
    lowStockProducts,
    monthlySeries: Array.from(monthlyMap.values()),
    recentTransactions,
    recentActivities,
  });
});

// B. CUSTOMERS
erpRouter.get('/customers', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'customers', 'view');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const customers = erpStore.getTenantTable(sid, 'customers', []);
  if (req.query.ledgerFor) {
    const cid = sanitizeId(req.query.ledgerFor);
    const invoices = erpStore.getTenantTable(sid, 'invoices', []).filter((i) => i.customer_id === cid);
    const payments = erpStore.getTenantTable(sid, 'payments', []).filter((p) => p.customer_id === cid);
    const creditNotes = erpStore.getTenantTable(sid, 'credit_notes', []).filter((c) => c.customer_id === cid);
    const quotes = erpStore.getTenantTable(sid, 'quotations', []).filter((q) => q.customer_id === cid);
    return res.json({ success: true, ledger: { invoices, payments, creditNotes, quotes } });
  }
  res.json({ success: true, customers });
});

erpRouter.post('/customers', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'customers', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  if (!String(b.name || '').trim() || !String(b.mobile || '').trim()) {
    return res.status(400).json({ success: false, error: 'Customer name and mobile number are required.' });
  }

  const created = await erpStore.withLock(`tenant_${sid}`, async () => {
    const customers = erpStore.getTenantTable(sid, 'customers', []);
    const nowIso = new Date().toISOString();
    const opening = round2(Number(b.opening_balance) || 0);
    const cust = {
      id: newId('cust'),
      store_id: sid,
      name: String(b.name).trim(),
      company_name: String(b.company_name || '').trim(),
      mobile: String(b.mobile).trim(),
      email: String(b.email || '').trim().toLowerCase(),
      billing_address: String(b.billing_address || '').trim(),
      shipping_address: String(b.shipping_address || b.billing_address || '').trim(),
      state: String(b.state || ctx.store.state).trim(),
      state_code: resolveStateCode(b.state || ctx.store.state, b.state_code),
      pincode: String(b.pincode || '').trim(),
      gstin: String(b.gstin || '').trim().toUpperCase(),
      customer_type: b.customer_type || 'retail',
      opening_balance: opening,
      outstanding_balance: opening,
      advance_credit: 0,
      notes: String(b.notes || '').trim(),
      status: 'active',
      created_at: nowIso,
      updated_at: nowIso,
    };
    customers.unshift(cust);
    erpStore.saveTenantTable(sid, 'customers', customers);
    erpStore.appendAuditLog({
      store_id: sid,
      actor_id: ctx.actor.userId,
      actor_email: ctx.actor.email,
      actor_role: ctx.actor.membershipRole,
      action: 'customer.create',
      entity_type: 'customer',
      entity_id: cust.id,
      summary: `Added customer ${cust.name} (${cust.mobile})`,
    });
    return cust;
  });

  res.status(201).json({ success: true, customer: created });
});

erpRouter.put('/customers', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'customers', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  const id = sanitizeId(b.id);
  if (!id) return res.status(400).json({ success: false, error: 'Customer id required.' });

  const updated = await erpStore.withLock(`tenant_${sid}`, async () => {
    const customers = erpStore.getTenantTable(sid, 'customers', []);
    const cust = customers.find((c) => c.id === id);
    if (!cust) return null;
    for (const k of ['name', 'company_name', 'mobile', 'email', 'billing_address', 'shipping_address', 'state', 'pincode', 'gstin', 'customer_type', 'notes', 'status']) {
      if (b[k] !== undefined) cust[k] = typeof b[k] === 'string' ? b[k].trim() : b[k];
    }
    if (b.state || b.state_code) cust.state_code = resolveStateCode(cust.state, b.state_code);
    if (cust.gstin) cust.gstin = cust.gstin.toUpperCase();
    cust.updated_at = new Date().toISOString();
    erpStore.saveTenantTable(sid, 'customers', customers);
    erpStore.appendAuditLog({
      store_id: sid,
      actor_id: ctx.actor.userId,
      actor_email: ctx.actor.email,
      actor_role: ctx.actor.membershipRole,
      action: 'customer.update',
      entity_type: 'customer',
      entity_id: cust.id,
      summary: `Updated customer ${cust.name}`,
    });
    return cust;
  });

  if (!updated) return res.status(404).json({ success: false, error: 'Customer not found.' });
  res.json({ success: true, customer: updated });
});

erpRouter.delete('/customers', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'customers', 'delete');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const id = sanitizeId(req.query.id || req.body?.id);
  const hard = String(req.query.hard || '') === 'true';

  const result = await erpStore.withLock(`tenant_${sid}`, async () => {
    let customers = erpStore.getTenantTable(sid, 'customers', []);
    const idx = customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const cust = customers[idx];
    if (hard) {
      customers = customers.filter((c) => c.id !== id);
    } else {
      cust.status = cust.status === 'archived' ? 'active' : 'archived';
      cust.updated_at = new Date().toISOString();
    }
    erpStore.saveTenantTable(sid, 'customers', customers);
    erpStore.appendAuditLog({
      store_id: sid,
      actor_id: ctx.actor.userId,
      actor_email: ctx.actor.email,
      actor_role: ctx.actor.membershipRole,
      action: hard ? 'customer.delete' : 'customer.archive',
      entity_type: 'customer',
      entity_id: id,
      summary: `${hard ? 'Deleted' : 'Archived/Restored'} customer ${cust.name}`,
    });
    return { id, status: hard ? 'deleted' : cust.status };
  });

  if (!result) return res.status(404).json({ success: false, error: 'Customer not found.' });
  res.json({ success: true, ...result });
});

// C. INVENTORY (Products, Categories, Stock Adjustments & Valuation)
erpRouter.get('/inventory', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'inventory', 'view');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const products = erpStore.getTenantTable(sid, 'products', []);
  const categories = erpStore.getTenantTable(sid, 'categories', []);
  const transactions = erpStore.getTenantTable(sid, 'inventory_transactions', []);
  const valuation = products.reduce(
    (acc, p) => {
      if (p.item_type === 'product') {
        const qty = Number(p.current_stock) || 0;
        acc.totalUnits += qty;
        acc.purchaseValue = round2(acc.purchaseValue + qty * (Number(p.purchase_price) || 0));
        acc.retailValue = round2(acc.retailValue + qty * (Number(p.selling_price) || 0));
      }
      return acc;
    },
    { totalUnits: 0, purchaseValue: 0, retailValue: 0 }
  );
  res.json({ success: true, products, categories, transactions, valuation });
});

erpRouter.post('/inventory', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'inventory', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};

  try {
    const out = await erpStore.withLock(`tenant_${sid}`, async () => {
      const products = erpStore.getTenantTable(sid, 'products', []);
      const categories = erpStore.getTenantTable(sid, 'categories', []);
      const txns = erpStore.getTenantTable(sid, 'inventory_transactions', []);
      const nowIso = new Date().toISOString();

      // Add Category
      if (b.action === 'create_category') {
        if (!String(b.name || '').trim()) throw new Error('Category name is required.');
        const cat = {
          id: newId('cat'),
          store_id: sid,
          name: String(b.name).trim(),
          description: String(b.description || '').trim(),
          created_at: nowIso,
        };
        categories.push(cat);
        erpStore.saveTenantTable(sid, 'categories', categories);
        return { category: cat };
      }

      // Stock In / Stock Out / Adjustment
      if (b.action === 'adjust_stock') {
        const prod = products.find((p) => p.id === b.product_id);
        if (!prod) throw new Error('Product not found.');
        const mode = b.txn_type || 'adjustment';
        const qtyInput = Number(b.quantity) || 0;
        let delta = qtyInput;
        if (mode === 'stock_out') delta = -Math.abs(qtyInput);
        else if (mode === 'stock_in') delta = Math.abs(qtyInput);

        const before = Number(prod.current_stock) || 0;
        const after = round2(before + delta);
        if (after < 0) throw new Error(`Cannot reduce stock below 0 (Current: ${before}).`);
        prod.current_stock = after;
        prod.updated_at = nowIso;

        const txn = {
          id: newId('itx'),
          store_id: sid,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          txn_type: mode,
          qty_delta: delta,
          stock_before: before,
          stock_after: after,
          unit_cost: Number(b.unit_cost ?? prod.purchase_price) || 0,
          notes: String(b.notes || `Manual ${mode}`).trim(),
          created_by: ctx.actor.email,
          created_at: nowIso,
        };
        txns.unshift(txn);
        erpStore.saveTenantTable(sid, 'products', products);
        erpStore.saveTenantTable(sid, 'inventory_transactions', txns);
        erpStore.appendAuditLog({
          store_id: sid,
          actor_id: ctx.actor.userId,
          actor_email: ctx.actor.email,
          actor_role: ctx.actor.membershipRole,
          action: 'inventory.adjust',
          entity_type: 'product',
          entity_id: prod.id,
          summary: `Stock ${mode} (${delta >= 0 ? '+' : ''}${delta}) on ${prod.name}. New Stock: ${after}`,
        });
        return { product: prod, transaction: txn };
      }

      // Check Subscription Inventory Limit
      const plans = erpStore.getSubscriptions();
      const plan = plans.find((p) => p.id === ctx.store.subscription_plan_id) || plans[0];
      const maxInv = ctx.store.custom_max_inventory_items ?? plan.maxInventoryItems;
      if (maxInv > 0 && products.length >= maxInv) {
        throw new Error(`Inventory item limit (${maxInv}) reached for plan "${plan.name}".`);
      }

      if (!String(b.name || '').trim()) throw new Error('Product / Service name is required.');
      const opening = round2(Number(b.opening_stock ?? b.current_stock) || 0);
      const sku = String(b.sku || `SKU-${products.length + 101}`).trim();
      const prod = {
        id: newId('prd'),
        store_id: sid,
        item_type: b.item_type === 'service' ? 'service' : 'product',
        name: String(b.name).trim(),
        sku,
        barcode: String(b.barcode || '').trim(),
        image_url: String(b.image_url || '').trim(),
        category_id: String(b.category_id || '').trim(),
        category_name: String(b.category_name || 'General Merchandise').trim(),
        brand: String(b.brand || '').trim(),
        hsn_sac: String(b.hsn_sac || (b.item_type === 'service' ? '9983' : '4820')).trim(),
        gst_rate: Number(b.gst_rate ?? 18),
        purchase_price: round2(Number(b.purchase_price) || 0),
        selling_price: round2(Number(b.selling_price ?? b.retail_price) || 0),
        wholesale_price: round2(Number(b.wholesale_price ?? b.selling_price) || 0),
        retail_price: round2(Number(b.retail_price ?? b.selling_price) || 0),
        opening_stock: opening,
        current_stock: opening,
        min_stock_alert: Number(b.min_stock_alert ?? 5),
        unit: String(b.unit || 'PCS').trim(),
        variants: Array.isArray(b.variants) ? b.variants : [],
        description: String(b.description || '').trim(),
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      };

      products.unshift(prod);
      if (prod.item_type === 'product' && opening > 0) {
        txns.unshift({
          id: newId('itx'),
          store_id: sid,
          product_id: prod.id,
          product_name: prod.name,
          sku: prod.sku,
          txn_type: 'opening',
          qty_delta: opening,
          stock_before: 0,
          stock_after: opening,
          unit_cost: prod.purchase_price,
          notes: 'Opening stock balance',
          created_by: ctx.actor.email,
          created_at: nowIso,
        });
      }
      erpStore.saveTenantTable(sid, 'products', products);
      erpStore.saveTenantTable(sid, 'inventory_transactions', txns);
      erpStore.appendAuditLog({
        store_id: sid,
        actor_id: ctx.actor.userId,
        actor_email: ctx.actor.email,
        actor_role: ctx.actor.membershipRole,
        action: 'inventory.create',
        entity_type: 'product',
        entity_id: prod.id,
        summary: `Added item ${prod.name} (${prod.sku}) with stock ${opening} ${prod.unit}`,
      });
      return { product: prod };
    });

    res.status(201).json({ success: true, ...out });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

erpRouter.put('/inventory', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'inventory', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  const id = sanitizeId(b.id);
  if (!id) return res.status(400).json({ success: false, error: 'Product id required.' });

  const updated = await erpStore.withLock(`tenant_${sid}`, async () => {
    const products = erpStore.getTenantTable(sid, 'products', []);
    const prod = products.find((p) => p.id === id);
    if (!prod) return null;
    for (const k of ['name', 'sku', 'barcode', 'image_url', 'category_name', 'brand', 'hsn_sac', 'gst_rate', 'purchase_price', 'selling_price', 'wholesale_price', 'retail_price', 'min_stock_alert', 'unit', 'variants', 'description', 'status']) {
      if (b[k] !== undefined) prod[k] = b[k];
    }
    prod.updated_at = new Date().toISOString();
    erpStore.saveTenantTable(sid, 'products', products);
    return prod;
  });

  if (!updated) return res.status(404).json({ success: false, error: 'Product not found.' });
  res.json({ success: true, product: updated });
});

erpRouter.delete('/inventory', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'inventory', 'delete');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const id = sanitizeId(req.query.id || req.body?.id);
  await erpStore.withLock(`tenant_${sid}`, async () => {
    const products = erpStore.getTenantTable(sid, 'products', []).filter((p) => p.id !== id);
    erpStore.saveTenantTable(sid, 'products', products);
  });
  res.json({ success: true, id });
});

// D. QUOTES
erpRouter.get('/quotes', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'quotes', 'view');
  if (!ctx) return;
  res.json({ success: true, quotes: erpStore.getTenantTable(ctx.store.store_id, 'quotations', []) });
});

erpRouter.post('/quotes', async (req, res) => {
  const b = req.body || {};
  if (b.action === 'convert') {
    const ctx = authorizeStoreAccess(req, res, 'invoices', 'create');
    if (!ctx) return;
    const sid = ctx.store.store_id;
    try {
      const quotes = erpStore.getTenantTable(sid, 'quotations', []);
      const q = quotes.find((item) => item.id === b.quote_id);
      if (!q) return res.status(404).json({ success: false, error: 'Quotation not found.' });
      if (q.status === 'converted' && q.converted_invoice_id) {
        return res.status(400).json({ success: false, error: `Quote already converted to ${q.converted_invoice_number}.` });
      }
      const inv = await erpStore.createInvoiceAtomic(
        sid,
        {
          customer_id: q.customer_id,
          invoice_type: b.invoice_type || 'tax',
          source_quote_id: q.id,
          items: q.items,
          shipping_charge: q.shipping_charge,
          notes: q.notes,
          terms: q.terms,
        },
        ctx.actor
      );
      await erpStore.withLock(`tenant_${sid}`, async () => {
        const list = erpStore.getTenantTable(sid, 'quotations', []);
        const target = list.find((item) => item.id === q.id);
        if (target) {
          target.status = 'converted';
          target.converted_invoice_id = inv.id;
          target.converted_invoice_number = inv.invoice_number;
          target.updated_at = new Date().toISOString();
          erpStore.saveTenantTable(sid, 'quotations', list);
        }
      });
      return res.json({ success: true, invoice: inv });
    } catch (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  const ctx = authorizeStoreAccess(req, res, 'quotes', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  try {
    const quote = await erpStore.withLock(`tenant_${sid}`, async () => {
      const settings = erpStore.getTenantTable(sid, 'settings', erpStore.buildDefaultStoreSettings(ctx.store));
      const customers = erpStore.getTenantTable(sid, 'customers', []);
      const products = erpStore.getTenantTable(sid, 'products', []);
      const quotes = erpStore.getTenantTable(sid, 'quotations', []);

      const cust = customers.find((c) => c.id === b.customer_id);
      if (!cust) throw new Error('Customer required.');
      const calc = erpStore.computeDocumentLines(
        b.items,
        settings.state_code || '09',
        cust.state_code || settings.state_code || '09',
        products,
        b.shipping_charge || 0
      );

      settings.counters = settings.counters || {};
      settings.counters.quote = (Number(settings.counters.quote) || 0) + 1;
      const qNo = `${settings.quote_prefix || 'QT-'}${String(settings.counters.quote).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();
      const q = {
        id: newId('qt'),
        store_id: sid,
        quote_number: qNo,
        customer_id: cust.id,
        customer_name: cust.name,
        customer_company: cust.company_name || '',
        customer_email: cust.email || '',
        customer_mobile: cust.mobile || '',
        customer_gstin: cust.gstin || '',
        customer_state: cust.state,
        customer_state_code: cust.state_code,
        customer_address: cust.billing_address || '',
        quote_date: b.quote_date || nowIso.slice(0, 10),
        valid_until: b.valid_until || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
        ...calc,
        status: b.status || 'sent',
        notes: b.notes || '',
        terms: b.terms || settings.terms_and_conditions || '',
        created_by: ctx.actor.email,
        created_at: nowIso,
        updated_at: nowIso,
      };
      quotes.unshift(q);
      erpStore.saveTenantTable(sid, 'settings', settings);
      erpStore.saveTenantTable(sid, 'quotations', quotes);
      return q;
    });
    res.status(201).json({ success: true, quote });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

erpRouter.put('/quotes', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'quotes', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  const quotes = erpStore.getTenantTable(sid, 'quotations', []);
  const q = quotes.find((i) => i.id === b.id);
  if (!q) return res.status(404).json({ success: false, error: 'Quotation not found.' });
  if (b.status) q.status = b.status;
  q.updated_at = new Date().toISOString();
  erpStore.saveTenantTable(sid, 'quotations', quotes);
  res.json({ success: true, quote: q });
});

// E. INVOICES
erpRouter.get('/invoices', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'invoices', 'view');
  if (!ctx) return;
  const invoices = erpStore.getTenantTable(ctx.store.store_id, 'invoices', []);
  res.json({ success: true, invoices });
});

erpRouter.post('/invoices', async (req, res) => {
  const b = req.body || {};
  if (b.action === 'cancel') {
    const ctx = authorizeStoreAccess(req, res, 'invoices', 'edit');
    if (!ctx) return;
    try {
      const inv = await erpStore.cancelInvoiceAtomic(ctx.store.store_id, b.invoice_id, b.reason, ctx.actor);
      return res.json({ success: true, invoice: inv });
    } catch (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }
  const ctx = authorizeStoreAccess(req, res, 'invoices', 'create');
  if (!ctx) return;
  try {
    const invoice = await erpStore.createInvoiceAtomic(ctx.store.store_id, b, ctx.actor);
    res.status(201).json({ success: true, invoice });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Server-side PDF download for Invoice / Quote / Challan / Credit Note / Payment Receipt
erpRouter.get('/pdf', (req, res) => {
  const type = String(req.query.type || 'invoice');
  const id = sanitizeId(req.query.id);
  const modMap = { invoice: 'invoices', quote: 'quotes', challan: 'delivery_challans', credit_note: 'credit_notes', payment: 'payments' };
  const ctx = authorizeStoreAccess(req, res, modMap[type] || 'invoices', 'export');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const store = ctx.store;

  const lines = [
    `${store.business_name} (${store.store_code})`,
    `GSTIN: ${store.gstin || 'Unregistered'} | State: ${store.state} (${store.state_code}) | Phone: ${store.mobile}`,
    `Address: ${store.address}, ${store.city}, ${store.district} - ${store.pincode}`,
    '--------------------------------------------------------------------------------',
  ];

  if (type === 'invoice') {
    const inv = erpStore.getTenantTable(sid, 'invoices', []).find((x) => x.id === id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found' });
    lines.push(`${inv.invoice_type.toUpperCase()} INVOICE: ${inv.invoice_number}   |   Date: ${inv.invoice_date}   |   Due: ${inv.due_date}`);
    lines.push(`Bill To: ${inv.customer_name} ${inv.customer_company ? '(' + inv.customer_company + ')' : ''} | GSTIN: ${inv.customer_gstin || 'N/A'}`);
    lines.push(`Place of Supply: ${inv.customer_state} (${inv.customer_state_code}) | Status: ${inv.payment_status.toUpperCase()}`);
    lines.push('--------------------------------------------------------------------------------');
    for (const it of inv.items || []) {
      lines.push(`${it.name} [HSN:${it.hsn_sac}] x ${it.quantity} ${it.unit} @ Rs.${it.unit_price} | GST ${it.gst_rate}% -> Rs.${it.line_total}`);
    }
    lines.push('--------------------------------------------------------------------------------');
    lines.push(`Taxable: Rs.${inv.taxable_value} | CGST: Rs.${inv.cgst_total} | SGST: Rs.${inv.sgst_total} | IGST: Rs.${inv.igst_total}`);
    lines.push(`GRAND TOTAL: Rs.${inv.grand_total} | Paid: Rs.${inv.amount_paid} | Balance Due: Rs.${inv.balance_due}`);
  } else if (type === 'quote') {
    const q = erpStore.getTenantTable(sid, 'quotations', []).find((x) => x.id === id);
    if (!q) return res.status(404).json({ error: 'Quote not found' });
    lines.push(`QUOTATION: ${q.quote_number} | Date: ${q.quote_date} | Valid Until: ${q.valid_until}`);
    lines.push(`Customer: ${q.customer_name} | Status: ${q.status.toUpperCase()}`);
    lines.push('--------------------------------------------------------------------------------');
    for (const it of q.items || []) {
      lines.push(`${it.name} [HSN:${it.hsn_sac}] x ${it.quantity} ${it.unit} @ Rs.${it.unit_price} -> Rs.${it.line_total}`);
    }
    lines.push('--------------------------------------------------------------------------------');
    lines.push(`TOTAL QUOTED AMOUNT: Rs.${q.grand_total}`);
  } else if (type === 'challan') {
    const dc = erpStore.getTenantTable(sid, 'delivery_challans', []).find((x) => x.id === id);
    if (!dc) return res.status(404).json({ error: 'Challan not found' });
    lines.push(`DELIVERY CHALLAN: ${dc.challan_number} | Date: ${dc.challan_date} | Status: ${dc.status.toUpperCase()}`);
    lines.push(`Consignee: ${dc.customer_name} | Delivery: ${dc.delivery_address}`);
    lines.push(`Transport: ${dc.transport_name || '-'} | Vehicle: ${dc.vehicle_number || '-'}`);
    lines.push('--------------------------------------------------------------------------------');
    for (const it of dc.items || []) {
      lines.push(`${it.name} [HSN:${it.hsn_sac}] | Qty: ${it.quantity} ${it.unit}`);
    }
  } else if (type === 'credit_note') {
    const cn = erpStore.getTenantTable(sid, 'credit_notes', []).find((x) => x.id === id);
    if (!cn) return res.status(404).json({ error: 'Credit Note not found' });
    lines.push(`GST CREDIT NOTE: ${cn.credit_note_number} | Against Invoice: ${cn.invoice_number}`);
    lines.push(`Customer: ${cn.customer_name} | Date: ${cn.credit_date} | Reason: ${cn.reason_type}`);
    lines.push('--------------------------------------------------------------------------------');
    for (const it of cn.items || []) {
      lines.push(`${it.name} x ${it.quantity} ${it.unit} -> Rs.${it.line_total}`);
    }
    lines.push(`TOTAL CREDIT VALUE: Rs.${cn.grand_total}`);
  } else if (type === 'payment') {
    const p = erpStore.getTenantTable(sid, 'payments', []).find((x) => x.id === id);
    if (!p) return res.status(404).json({ error: 'Payment Receipt not found' });
    lines.push(`PAYMENT RECEIPT: ${p.receipt_number} | Date: ${p.payment_date}`);
    lines.push(`Received From: ${p.customer_name} | Mode: ${p.payment_mode} | Ref: ${p.reference_number || '-'}`);
    lines.push(`AMOUNT RECEIVED: Rs.${p.amount_received} | Advance Credit: Rs.${p.advance_amount}`);
  }

  const pdfBuf = generateErpPdfBuffer(lines);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${type}_${id}.pdf"`);
  res.send(pdfBuf);
});

// F. RECURRING INVOICES
erpRouter.get('/recurring-invoices', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'recurring_invoices', 'view');
  if (!ctx) return;
  res.json({ success: true, templates: erpStore.getTenantTable(ctx.store.store_id, 'recurring_invoices', []) });
});

erpRouter.post('/recurring-invoices', async (req, res) => {
  const b = req.body || {};
  if (b.action === 'run_due') {
    const ctx = authorizeStoreAccess(req, res, 'recurring_invoices', 'create');
    if (!ctx) return;
    const sid = ctx.store.store_id;
    const today = new Date().toISOString().slice(0, 10);
    const templates = erpStore.getTenantTable(sid, 'recurring_invoices', []);
    const generated = [];
    for (const tpl of templates) {
      if (tpl.status === 'active' && tpl.next_run_date && tpl.next_run_date <= today) {
        if (tpl.end_date && tpl.next_run_date > tpl.end_date) {
          tpl.status = 'completed';
          continue;
        }
        try {
          const inv = await erpStore.createInvoiceAtomic(
            sid,
            {
              customer_id: tpl.customer_id,
              invoice_type: tpl.invoice_type || 'tax',
              source_recurring_id: tpl.id,
              items: tpl.items,
              shipping_charge: tpl.shipping_charge || 0,
              due_date: new Date(Date.now() + (tpl.payment_terms_days || 15) * 86400000).toISOString().slice(0, 10),
              notes: `Auto-generated from recurring template "${tpl.template_name}"`,
            },
            ctx.actor
          );
          generated.push(inv);
          const nextDt = new Date(tpl.next_run_date);
          if (tpl.frequency === 'daily') nextDt.setDate(nextDt.getDate() + 1);
          else if (tpl.frequency === 'weekly') nextDt.setDate(nextDt.getDate() + 7);
          else if (tpl.frequency === 'yearly') nextDt.setFullYear(nextDt.getFullYear() + 1);
          else nextDt.setMonth(nextDt.getMonth() + 1);
          tpl.next_run_date = nextDt.toISOString().slice(0, 10);
          tpl.generated_count = (tpl.generated_count || 0) + 1;
          tpl.generated_invoice_ids = [...(tpl.generated_invoice_ids || []), inv.id];
          tpl.last_generated_at = new Date().toISOString();
        } catch {}
      }
    }
    erpStore.saveTenantTable(sid, 'recurring_invoices', templates);
    return res.json({ success: true, generatedCount: generated.length, generated, templates });
  }

  const ctx = authorizeStoreAccess(req, res, 'recurring_invoices', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  try {
    const customers = erpStore.getTenantTable(sid, 'customers', []);
    const products = erpStore.getTenantTable(sid, 'products', []);
    const cust = customers.find((c) => c.id === b.customer_id);
    if (!cust) return res.status(400).json({ success: false, error: 'Customer required.' });
    const calc = erpStore.computeDocumentLines(b.items, ctx.store.state_code, cust.state_code, products, b.shipping_charge || 0);
    const nowIso = new Date().toISOString();
    const tpl = {
      id: newId('rec'),
      store_id: sid,
      template_name: String(b.template_name || `Recurring - ${cust.name}`).trim(),
      customer_id: cust.id,
      customer_name: cust.name,
      invoice_type: b.invoice_type || 'tax',
      frequency: ['daily', 'weekly', 'monthly', 'yearly'].includes(b.frequency) ? b.frequency : 'monthly',
      start_date: b.start_date || nowIso.slice(0, 10),
      next_run_date: b.next_run_date || b.start_date || nowIso.slice(0, 10),
      end_date: b.end_date || '',
      payment_terms_days: Number(b.payment_terms_days) || 15,
      items: calc.items,
      shipping_charge: calc.shipping_charge,
      notes: b.notes || '',
      status: 'active',
      generated_count: 0,
      generated_invoice_ids: [],
      created_by: ctx.actor.email,
      created_at: nowIso,
      updated_at: nowIso,
    };
    const templates = erpStore.getTenantTable(sid, 'recurring_invoices', []);
    templates.unshift(tpl);
    erpStore.saveTenantTable(sid, 'recurring_invoices', templates);
    res.status(201).json({ success: true, template: tpl });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

erpRouter.put('/recurring-invoices', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'recurring_invoices', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const templates = erpStore.getTenantTable(sid, 'recurring_invoices', []);
  const tpl = templates.find((t) => t.id === req.body?.id);
  if (!tpl) return res.status(404).json({ success: false, error: 'Template not found.' });
  if (req.body.status) tpl.status = req.body.status;
  if (req.body.next_run_date) tpl.next_run_date = req.body.next_run_date;
  tpl.updated_at = new Date().toISOString();
  erpStore.saveTenantTable(sid, 'recurring_invoices', templates);
  res.json({ success: true, template: tpl });
});

// G. DELIVERY CHALLANS
erpRouter.get('/delivery-challans', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'delivery_challans', 'view');
  if (!ctx) return;
  res.json({ success: true, challans: erpStore.getTenantTable(ctx.store.store_id, 'delivery_challans', []) });
});

erpRouter.post('/delivery-challans', async (req, res) => {
  const b = req.body || {};
  if (b.action === 'convert') {
    const ctx = authorizeStoreAccess(req, res, 'invoices', 'create');
    if (!ctx) return;
    const sid = ctx.store.store_id;
    try {
      const challans = erpStore.getTenantTable(sid, 'delivery_challans', []);
      const dc = challans.find((c) => c.id === b.challan_id);
      if (!dc) return res.status(404).json({ success: false, error: 'Delivery Challan not found.' });
      if (dc.status === 'invoiced' && dc.converted_invoice_id) {
        return res.status(400).json({ success: false, error: `Challan already converted to ${dc.converted_invoice_number}.` });
      }
      const inv = await erpStore.createInvoiceAtomic(
        sid,
        {
          customer_id: dc.customer_id,
          invoice_type: b.invoice_type || 'tax',
          source_challan_id: dc.id,
          items: dc.items,
          notes: `Converted from Delivery Challan ${dc.challan_number}`,
        },
        ctx.actor
      );
      dc.status = 'invoiced';
      dc.converted_invoice_id = inv.id;
      dc.converted_invoice_number = inv.invoice_number;
      dc.updated_at = new Date().toISOString();
      erpStore.saveTenantTable(sid, 'delivery_challans', challans);
      return res.json({ success: true, invoice: inv, challan: dc });
    } catch (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  const ctx = authorizeStoreAccess(req, res, 'delivery_challans', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const settings = erpStore.getTenantTable(sid, 'settings', erpStore.buildDefaultStoreSettings(ctx.store));
  const customers = erpStore.getTenantTable(sid, 'customers', []);
  const products = erpStore.getTenantTable(sid, 'products', []);
  const cust = customers.find((c) => c.id === b.customer_id);
  if (!cust) return res.status(400).json({ success: false, error: 'Customer is required.' });
  if (!Array.isArray(b.items) || b.items.length === 0) return res.status(400).json({ success: false, error: 'Items required.' });

  settings.counters = settings.counters || {};
  settings.counters.challan = (Number(settings.counters.challan) || 0) + 1;
  const dcNo = `${settings.challan_prefix || 'DC-'}${String(settings.counters.challan).padStart(4, '0')}`;
  const items = b.items.map((it) => {
    const p = products.find((x) => x.id === it.product_id);
    return {
      product_id: p?.id || it.product_id || '',
      name: it.name || p?.name || 'Item',
      sku: it.sku || p?.sku || '',
      hsn_sac: it.hsn_sac || p?.hsn_sac || '4820',
      unit: it.unit || p?.unit || 'PCS',
      quantity: Number(it.quantity) || 1,
      unit_price: Number(it.unit_price ?? p?.selling_price ?? 0),
      gst_rate: Number(it.gst_rate ?? p?.gst_rate ?? 18),
    };
  });
  const nowIso = new Date().toISOString();
  const dc = {
    id: newId('dc'),
    store_id: sid,
    challan_number: dcNo,
    customer_id: cust.id,
    customer_name: cust.name,
    customer_mobile: cust.mobile || '',
    customer_gstin: cust.gstin || '',
    customer_state: cust.state,
    customer_state_code: cust.state_code,
    challan_date: b.challan_date || nowIso.slice(0, 10),
    delivery_address: b.delivery_address || cust.shipping_address || cust.billing_address || '',
    transport_name: b.transport_name || '',
    vehicle_number: b.vehicle_number || '',
    lr_number: b.lr_number || '',
    items,
    total_qty: round2(items.reduce((s, x) => s + x.quantity, 0)),
    estimated_value: round2(items.reduce((s, x) => s + x.quantity * x.unit_price, 0)),
    status: b.status || 'dispatched',
    notes: b.notes || '',
    created_by: ctx.actor.email,
    created_at: nowIso,
    updated_at: nowIso,
  };
  const challans = erpStore.getTenantTable(sid, 'delivery_challans', []);
  challans.unshift(dc);
  erpStore.saveTenantTable(sid, 'settings', settings);
  erpStore.saveTenantTable(sid, 'delivery_challans', challans);
  res.status(201).json({ success: true, challan: dc });
});

erpRouter.put('/delivery-challans', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'delivery_challans', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const challans = erpStore.getTenantTable(sid, 'delivery_challans', []);
  const dc = challans.find((c) => c.id === req.body?.id);
  if (!dc) return res.status(404).json({ success: false, error: 'Challan not found.' });
  if (req.body.status) dc.status = req.body.status;
  dc.updated_at = new Date().toISOString();
  erpStore.saveTenantTable(sid, 'delivery_challans', challans);
  res.json({ success: true, challan: dc });
});

// H. PAYMENTS RECEIVED
erpRouter.get('/payments', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'payments', 'view');
  if (!ctx) return;
  res.json({ success: true, payments: erpStore.getTenantTable(ctx.store.store_id, 'payments', []) });
});

erpRouter.post('/payments', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'payments', 'create');
  if (!ctx) return;
  try {
    const payment = await erpStore.recordPaymentAtomic(ctx.store.store_id, req.body || {}, ctx.actor);
    res.status(201).json({ success: true, payment });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// I. CREDIT NOTES
erpRouter.get('/credit-notes', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'credit_notes', 'view');
  if (!ctx) return;
  res.json({ success: true, creditNotes: erpStore.getTenantTable(ctx.store.store_id, 'credit_notes', []) });
});

erpRouter.post('/credit-notes', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'credit_notes', 'create');
  if (!ctx) return;
  try {
    const cn = await erpStore.createCreditNoteAtomic(ctx.store.store_id, req.body || {}, ctx.actor);
    res.status(201).json({ success: true, creditNote: cn });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// J. EXPENSES
erpRouter.get('/expenses', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'expenses', 'view');
  if (!ctx) return;
  res.json({ success: true, expenses: erpStore.getTenantTable(ctx.store.store_id, 'expenses', []) });
});

erpRouter.post('/expenses', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'expenses', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  if (!b.category || !b.vendor_name) return res.status(400).json({ success: false, error: 'Category and vendor are required.' });
  let billDocId = '';
  if (b.bill_base64) {
    const doc = erpStore.savePrivateDocument(
      sid,
      {
        doc_type: 'additional_document',
        label: `Expense Bill - ${b.vendor_name}`,
        original_filename: b.bill_filename || 'bill.pdf',
        mime_type: b.bill_mime || 'application/pdf',
        uploaded_by: ctx.actor.email,
      },
      b.bill_base64
    );
    billDocId = doc.id;
  }
  const taxable = round2(Number(b.taxable_amount) || 0);
  const gstRate = Math.max(0, Number(b.gst_rate) || 0);
  const gstAmt = round2(b.gst_amount !== undefined ? Number(b.gst_amount) : (taxable * gstRate) / 100);
  const total = round2(taxable + gstAmt);
  const exp = {
    id: newId('exp'),
    store_id: sid,
    category: String(b.category).trim(),
    vendor_name: String(b.vendor_name).trim(),
    vendor_gstin: String(b.vendor_gstin || '').trim().toUpperCase(),
    expense_date: b.expense_date || new Date().toISOString().slice(0, 10),
    payment_mode: b.payment_mode || 'Bank Transfer',
    reference_number: String(b.reference_number || '').trim(),
    taxable_amount: taxable,
    gst_rate: gstRate,
    gst_amount: gstAmt,
    total_amount: total,
    itc_eligible: b.itc_eligible !== false && gstAmt > 0,
    is_recurring: Boolean(b.is_recurring),
    recurring_frequency: b.recurring_frequency || 'monthly',
    bill_doc_id: billDocId,
    bill_filename: b.bill_filename || '',
    status: b.status === 'payable' ? 'payable' : 'paid',
    notes: String(b.notes || '').trim(),
    created_by: ctx.actor.email,
    created_at: new Date().toISOString(),
  };
  const list = erpStore.getTenantTable(sid, 'expenses', []);
  list.unshift(exp);
  erpStore.saveTenantTable(sid, 'expenses', list);
  res.status(201).json({ success: true, expense: exp });
});

erpRouter.put('/expenses', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'expenses', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  const list = erpStore.getTenantTable(sid, 'expenses', []);
  const exp = list.find((e) => e.id === b.id);
  if (!exp) return res.status(404).json({ success: false, error: 'Expense not found.' });
  if (b.status) exp.status = b.status === 'payable' ? 'payable' : 'paid';
  if (b.payment_mode !== undefined) exp.payment_mode = String(b.payment_mode);
  if (b.reference_number !== undefined) exp.reference_number = String(b.reference_number).trim();
  if (b.notes !== undefined) exp.notes = String(b.notes).trim();
  exp.updated_at = new Date().toISOString();
  erpStore.saveTenantTable(sid, 'expenses', list);
  erpStore.appendAuditLog({
    store_id: sid,
    actor_id: ctx.actor.userId,
    actor_email: ctx.actor.email,
    actor_role: ctx.actor.membershipRole,
    action: 'expense.update',
    entity_type: 'expense',
    entity_id: exp.id,
    summary: `Updated expense ${exp.vendor_name} (${exp.status})`,
  });
  res.json({ success: true, expense: exp });
});

erpRouter.delete('/expenses', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'expenses', 'delete');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const id = sanitizeId(req.query.id || req.body?.id);
  const list = erpStore.getTenantTable(sid, 'expenses', []).filter((e) => e.id !== id);
  erpStore.saveTenantTable(sid, 'expenses', list);
  res.json({ success: true, id });
});

// K. TIME TRACKING (Projects + Live Timer + Manual Entries)
erpRouter.get('/time-tracking', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'time_tracking', 'view');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  res.json({
    success: true,
    projects: erpStore.getTenantTable(sid, 'projects', []),
    entries: erpStore.getTenantTable(sid, 'time_entries', []),
  });
});

erpRouter.post('/time-tracking', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'time_tracking', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};
  const projects = erpStore.getTenantTable(sid, 'projects', []);
  const entries = erpStore.getTenantTable(sid, 'time_entries', []);
  const nowIso = new Date().toISOString();

  if (b.action === 'create_project') {
    if (!b.name) return res.status(400).json({ success: false, error: 'Project name is required.' });
    const proj = {
      id: newId('prj'),
      store_id: sid,
      name: String(b.name).trim(),
      customer_id: b.customer_id || '',
      customer_name: b.customer_name || '',
      description: b.description || '',
      hourly_rate: Number(b.hourly_rate) || 0,
      assigned_members: Array.isArray(b.assigned_members) ? b.assigned_members : [],
      status: 'active',
      created_by: ctx.actor.email,
      created_at: nowIso,
    };
    projects.unshift(proj);
    erpStore.saveTenantTable(sid, 'projects', projects);
    return res.status(201).json({ success: true, project: proj });
  }

  if (b.action === 'stop_timer') {
    const ent = entries.find((e) => e.id === b.entry_id && e.is_running);
    if (!ent) return res.status(404).json({ success: false, error: 'Running timer not found.' });
    const endMs = Date.now();
    const startMs = new Date(ent.start_time).getTime();
    ent.end_time = nowIso;
    ent.duration_seconds = Math.max(1, Math.round((endMs - startMs) / 1000));
    ent.is_running = false;
    erpStore.saveTenantTable(sid, 'time_entries', entries);
    return res.json({ success: true, entry: ent });
  }

  const proj = projects.find((p) => p.id === b.project_id);
  const isTimer = b.action === 'start_timer';
  const entry = {
    id: newId('tim'),
    store_id: sid,
    project_id: proj?.id || '',
    project_name: proj?.name || b.project_name || 'General Store Task',
    task_title: String(b.task_title || 'Work Log').trim(),
    member_id: ctx.actor.userId,
    member_name: b.member_name || ctx.actor.name,
    member_email: ctx.actor.email,
    entry_type: isTimer ? 'timer' : 'manual',
    start_time: b.start_time || nowIso,
    end_time: isTimer ? '' : b.end_time || nowIso,
    duration_seconds: isTimer ? 0 : Math.max(60, Math.round((Number(b.hours) || 1) * 3600)),
    is_running: isTimer,
    billable: b.billable !== false,
    hourly_rate: Number(b.hourly_rate ?? proj?.hourly_rate ?? 0),
    notes: b.notes || '',
    created_at: nowIso,
  };
  entries.unshift(entry);
  erpStore.saveTenantTable(sid, 'time_entries', entries);
  res.status(201).json({ success: true, entry });
});

// Helper to build GST Summary data
const buildGstSummary = (sid, fromDate, toDate) => {
  const inRange = (d) => (!fromDate || d >= fromDate) && (!toDate || d <= toDate);
  const invoices = erpStore.getTenantTable(sid, 'invoices', []).filter((i) => i.payment_status !== 'cancelled' && inRange(i.invoice_date));
  const creditNotes = erpStore.getTenantTable(sid, 'credit_notes', []).filter((c) => inRange(c.credit_date));
  const expenses = erpStore.getTenantTable(sid, 'expenses', []).filter((e) => inRange(e.expense_date));

  const output = {
    taxable: round2(invoices.reduce((s, i) => s + (i.taxable_value || 0), 0) - creditNotes.reduce((s, c) => s + (c.taxable_value || 0), 0)),
    cgst: round2(invoices.reduce((s, i) => s + (i.cgst_total || 0), 0) - creditNotes.reduce((s, c) => s + (c.cgst_total || 0), 0)),
    sgst: round2(invoices.reduce((s, i) => s + (i.sgst_total || 0), 0) - creditNotes.reduce((s, c) => s + (c.sgst_total || 0), 0)),
    igst: round2(invoices.reduce((s, i) => s + (i.igst_total || 0), 0) - creditNotes.reduce((s, c) => s + (c.igst_total || 0), 0)),
  };
  output.total = round2(output.cgst + output.sgst + output.igst);

  const itcExps = expenses.filter((e) => e.itc_eligible);
  const input = {
    taxable: round2(itcExps.reduce((s, e) => s + (e.taxable_amount || 0), 0)),
    totalGst: round2(itcExps.reduce((s, e) => s + (e.gst_amount || 0), 0)),
  };

  // HSN-wise summary
  const hsnMap = new Map();
  for (const inv of invoices) {
    for (const it of inv.items || []) {
      const code = it.hsn_sac || 'MISC';
      const cur = hsnMap.get(code) || { hsn_sac: code, qty: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 };
      cur.qty = round2(cur.qty + it.quantity);
      cur.taxable = round2(cur.taxable + it.taxable_amount);
      cur.cgst = round2(cur.cgst + it.cgst_amount);
      cur.sgst = round2(cur.sgst + it.sgst_amount);
      cur.igst = round2(cur.igst + it.igst_amount);
      cur.total = round2(cur.total + it.line_total);
      hsnMap.set(code, cur);
    }
  }

  const gstr1B2B = invoices.filter((i) => Boolean(i.customer_gstin));
  const gstr1B2C = invoices.filter((i) => !i.customer_gstin);
  const validationWarnings = invoices
    .filter((i) => !i.items?.every((x) => x.hsn_sac) || (i.customer_gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(i.customer_gstin)))
    .map((i) => ({ invoice_number: i.invoice_number, issue: 'Verify HSN code or 15-character customer GSTIN format.' }));

  return {
    disclaimer: 'Filing-ready GST registers & GSTR-1 / GSTR-3B preparation data. Verify with your tax practitioner before filing on the official GSTN portal.',
    salesRegister: invoices,
    purchaseRegister: expenses,
    creditNotes,
    outputSummary: output,
    inputSummary: input,
    netTaxPayableEstimate: round2(Math.max(0, output.total - input.totalGst)),
    hsnSummary: Array.from(hsnMap.values()),
    gstr1: { b2bCount: gstr1B2B.length, b2bTotal: round2(gstr1B2B.reduce((s, i) => s + i.grand_total, 0)), b2cCount: gstr1B2C.length, b2cTotal: round2(gstr1B2C.reduce((s, i) => s + i.grand_total, 0)) },
    validationWarnings,
  };
};

// L. GST FILING & M. BUSINESS REPORTS
erpRouter.get('/gst-filing', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'gst_filing', 'view');
  if (!ctx) return;
  const summary = buildGstSummary(ctx.store.store_id, String(req.query.from || ''), String(req.query.to || ''));
  res.json({ success: true, ...summary });
});

erpRouter.get('/gst-filing/export', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'gst_filing', 'export');
  if (!ctx) return;
  const format = String(req.query.format || 'csv').toLowerCase();
  const reportType = String(req.query.report || 'sales_register');
  const data = buildGstSummary(ctx.store.store_id, String(req.query.from || ''), String(req.query.to || ''));

  let headers = ['Invoice No', 'Date', 'Customer', 'GSTIN', 'State', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total'];
  let rows = data.salesRegister.map((i) => [i.invoice_number, i.invoice_date, i.customer_name, i.customer_gstin || 'URD', i.customer_state, i.taxable_value, i.cgst_total, i.sgst_total, i.igst_total, i.grand_total]);
  if (reportType === 'hsn') {
    headers = ['HSN/SAC', 'Qty', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Total'];
    rows = data.hsnSummary.map((h) => [h.hsn_sac, h.qty, h.taxable, h.cgst, h.sgst, h.igst, h.total]);
  } else if (reportType === 'purchase_register') {
    headers = ['Date', 'Vendor', 'Vendor GSTIN', 'Category', 'Taxable', 'GST Rate', 'ITC GST Amount', 'Total'];
    rows = data.purchaseRegister.map((e) => [e.expense_date, e.vendor_name, e.vendor_gstin || '-', e.category, e.taxable_amount, e.gst_rate, e.gst_amount, e.total_amount]);
  }

  if (format === 'xls' || format === 'excel') {
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gst_${reportType}.xls"`);
    return res.send(toExcelHtml(`GST ${reportType.toUpperCase()} - ${ctx.store.business_name}`, headers, rows));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="gst_${reportType}.csv"`);
  res.send(toCsv(headers, rows));
});

erpRouter.get('/reports', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'reports', 'view');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const from = String(req.query.from || '');
  const to = String(req.query.to || '');
  const inRange = (d) => (!from || d >= from) && (!to || d <= to);

  const invoices = erpStore.getTenantTable(sid, 'invoices', []).filter((i) => i.payment_status !== 'cancelled' && inRange(i.invoice_date));
  const expenses = erpStore.getTenantTable(sid, 'expenses', []).filter((e) => inRange(e.expense_date));
  const products = erpStore.getTenantTable(sid, 'products', []);
  const customers = erpStore.getTenantTable(sid, 'customers', []);
  const payments = erpStore.getTenantTable(sid, 'payments', []).filter((p) => inRange(p.payment_date));

  const salesTotal = round2(invoices.reduce((s, i) => s + i.grand_total, 0));
  const taxableRevenue = round2(invoices.reduce((s, i) => s + i.taxable_value, 0));
  const expenseTotal = round2(expenses.reduce((s, e) => s + e.total_amount, 0));
  const netProfit = round2(taxableRevenue - expenseTotal);

  const prodPerfMap = new Map();
  for (const inv of invoices) {
    for (const it of inv.items || []) {
      const k = it.product_id || it.name;
      const cur = prodPerfMap.get(k) || { name: it.name, sku: it.sku, qtySold: 0, revenue: 0 };
      cur.qtySold = round2(cur.qtySold + it.quantity);
      cur.revenue = round2(cur.revenue + it.line_total);
      prodPerfMap.set(k, cur);
    }
  }

  res.json({
    success: true,
    profitAndLoss: { salesTotal, taxableRevenue, expenseTotal, netProfit },
    customerOutstandings: customers.filter((c) => (c.outstanding_balance || 0) > 0),
    supplierPayables: expenses.filter((e) => e.status === 'payable'),
    productPerformance: Array.from(prodPerfMap.values()).sort((a, b) => b.revenue - a.revenue),
    inventoryValuation: products.map((p) => ({
      name: p.name,
      sku: p.sku,
      current_stock: p.current_stock,
      unit: p.unit,
      purchaseValue: round2((p.current_stock || 0) * (p.purchase_price || 0)),
      saleValue: round2((p.current_stock || 0) * (p.selling_price || 0)),
    })),
    payments,
    invoices,
    expenses,
  });
});

erpRouter.get('/reports/export', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'reports', 'export');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const type = String(req.query.type || 'sales').toLowerCase();
  const format = String(req.query.format || 'csv').toLowerCase();

  const invoices = erpStore.getTenantTable(sid, 'invoices', []).filter((i) => i.payment_status !== 'cancelled');
  const expenses = erpStore.getTenantTable(sid, 'expenses', []);
  const products = erpStore.getTenantTable(sid, 'products', []);
  const customers = erpStore.getTenantTable(sid, 'customers', []);
  const payments = erpStore.getTenantTable(sid, 'payments', []);

  let headers = ['Invoice No', 'Date', 'Customer', 'Status', 'Taxable', 'GST', 'Total', 'Balance Due'];
  let rows = invoices.map((i) => [i.invoice_number, i.invoice_date, i.customer_name, i.payment_status, i.taxable_value, i.total_gst, i.grand_total, i.balance_due]);

  if (type === 'inventory') {
    headers = ['Name', 'SKU', 'Category', 'HSN', 'Current Stock', 'Unit', 'Purchase Price', 'Selling Price', 'Valuation'];
    rows = products.map((p) => [p.name, p.sku, p.category_name, p.hsn_sac, p.current_stock, p.unit, p.purchase_price, p.selling_price, round2((p.current_stock || 0) * (p.purchase_price || 0))]);
  } else if (type === 'expenses') {
    headers = ['Date', 'Category', 'Vendor', 'Vendor GSTIN', 'Mode', 'Taxable', 'GST', 'Total', 'Status'];
    rows = expenses.map((e) => [e.expense_date, e.category, e.vendor_name, e.vendor_gstin || '-', e.payment_mode, e.taxable_amount, e.gst_amount, e.total_amount, e.status]);
  } else if (type === 'customers') {
    headers = ['Customer', 'Company', 'Mobile', 'Email', 'GSTIN', 'Type', 'Outstanding Balance'];
    rows = customers.map((c) => [c.name, c.company_name || '-', c.mobile, c.email || '-', c.gstin || '-', c.customer_type, c.outstanding_balance]);
  } else if (type === 'payments') {
    headers = ['Receipt No', 'Date', 'Customer', 'Mode', 'Ref', 'Amount Received', 'Allocated', 'Advance'];
    rows = payments.map((p) => [p.receipt_number, p.payment_date, p.customer_name, p.payment_mode, p.reference_number || '-', p.amount_received, p.allocated_total, p.advance_amount]);
  }

  if (format === 'pdf') {
    const lines = [
      `${ctx.store.business_name} — ${type.toUpperCase()} REPORT`,
      `Generated: ${new Date().toISOString().slice(0, 10)} | Records: ${rows.length}`,
      '--------------------------------------------------------------------------------',
      headers.join(' | '),
      ...rows.slice(0, 45).map((r) => r.join(' | ')),
    ];
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="report_${type}.pdf"`);
    return res.send(generateErpPdfBuffer(lines));
  }
  if (format === 'xls' || format === 'excel') {
    res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report_${type}.xls"`);
    return res.send(toExcelHtml(`${type.toUpperCase()} Report - ${ctx.store.business_name}`, headers, rows));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="report_${type}.csv"`);
  res.send(toCsv(headers, rows));
});

erpRouter.post('/share-email', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'invoices', 'export');
  if (!ctx) return;
  const { to, docType, docNumber, customerName, amount, message } = req.body || {};
  if (!to) return res.status(400).json({ success: false, error: 'Recipient email address required.' });
  const sent = await sendErpEmail({
    to,
    subject: `${docType || 'Document'} ${docNumber || ''} from ${ctx.store.business_name}`,
    html: `<p>Dear ${customerName || 'Customer'},</p><p>Please find your <strong>${docType || 'Document'} ${docNumber || ''}</strong> from <strong>${ctx.store.business_name}</strong>${amount ? ` for <strong>₹${Number(amount).toLocaleString('en-IN')}</strong>` : ''}.</p>${message ? `<p>${message}</p>` : ''}<p>Regards,<br/>${ctx.store.business_name} (${ctx.store.mobile})</p>`,
  });
  res.json({ success: true, sent, message: sent ? `Document emailed to ${to}` : 'Email logged (Resend API key required for live dispatch).' });
});

// N. FIVE-USER TEAM MANAGEMENT SYSTEM (Strict Backend Cap: 1 Owner + Max 5 Members)
erpRouter.get('/team', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'team', 'view');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const members = erpStore.getMemberships().filter((m) => m.store_id === sid).map(sanitizeMember);
  const additionalUsed = members.filter((m) => m.role_key !== 'owner' && m.status !== 'deactivated').length;
  const activity = erpStore.getAuditLogs().filter((l) => l.store_id === sid).slice(0, 40);
  res.json({
    success: true,
    members,
    maxAdditionalMembers: 5,
    additionalUsed,
    roles: ROLE_PERMISSION_PRESETS,
    activity,
  });
});

erpRouter.post('/team', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'team', 'create');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};

  try {
    const member = await erpStore.withLock('platform_memberships', async () => {
      const memberships = erpStore.getMemberships();
      const email = String(b.email || '').trim().toLowerCase();
      const mobile = String(b.mobile || '').trim();
      const staffPassword = String(b.staff_password || '');
      if (!email && !mobile) throw new Error('Email or mobile number is required to invite a team member.');
      if (staffPassword && staffPassword.length < 6) throw new Error('Staff password must be at least 6 characters.');

      // STRICT BACKEND ENFORCEMENT OF THE 5-USER LIMIT (Owner excluded!)
      const activeAdditionalCount = memberships.filter(
        (m) => m.store_id === sid && m.role_key !== 'owner' && m.status !== 'deactivated'
      ).length;
      const plans = erpStore.getSubscriptions();
      const plan = plans.find((p) => p.id === ctx.store.subscription_plan_id) || plans[0];
      const maxAllowed = Math.min(5, Number(ctx.store.custom_max_team_members || plan?.maxTeamMembersPerStore || 5));

      if (activeAdditionalCount >= maxAllowed) {
        throw new Error(`Team member limit reached (${maxAllowed} additional team members per store). Deactivate an existing member before adding a new user.`);
      }

      if (email && memberships.some((m) => m.store_id === sid && m.email.toLowerCase() === email && m.status !== 'deactivated')) {
        throw new Error('This email is already an active or invited member of this store.');
      }

      const roleKey = ROLE_PERMISSION_PRESETS[b.role_key] && b.role_key !== 'owner' ? b.role_key : 'sales_executive';
      const perms = b.role_key === 'custom' && b.permissions ? b.permissions : ROLE_PERMISSION_PRESETS[roleKey].permissions;
      const nowIso = new Date().toISOString();

      const rec = {
        id: newId('mem'),
        store_id: sid,
        user_id: `pending_${crypto.randomBytes(4).toString('hex')}`,
        full_name: String(b.full_name || email.split('@')[0] || 'Team Member').trim(),
        email,
        mobile,
        role_key: roleKey,
        role_label: String(b.role_label || ROLE_PERMISSION_PRESETS[roleKey].label),
        permissions: perms,
        status: 'invited',
        needs_password_setup: !staffPassword,
        ...(staffPassword ? { password_hash: hashPassword(staffPassword) } : {}),
        invited_by: ctx.actor.email,
        invited_at: nowIso,
      };
      memberships.push(rec);
      erpStore.saveMemberships(memberships);

      erpStore.addNotification({
        store_id: sid,
        recipient_email: email || ctx.store.owner_email,
        recipient_scope: 'user',
        event_type: 'team_invitation',
        title: `Invited to ${ctx.store.business_name} ERP`,
        message: `${ctx.actor.name} invited you as ${rec.role_label}. Sign in via Offline Store Staff Login (${ctx.store.store_code}) with ${email}.`,
      });
      erpStore.appendAuditLog({
        store_id: sid,
        actor_id: ctx.actor.userId,
        actor_email: ctx.actor.email,
        actor_role: ctx.actor.membershipRole,
        action: 'team.invite',
        entity_type: 'store_membership',
        entity_id: rec.id,
        summary: `Invited ${rec.full_name} (${email || mobile}) as ${rec.role_label}`,
      });
      return sanitizeMember(rec);
    });

    if (member.email) {
      sendErpEmail({
        to: member.email,
        subject: `Invitation: Join ${ctx.store.business_name} Store ERP on Kogniti Minds`,
        html: `<p>Hello ${member.full_name},</p><p>You have been invited by <strong>${ctx.actor.name}</strong> to join <strong>${ctx.store.business_name}</strong> as <strong>${member.role_label}</strong>.</p><p>Sign in at https://www.kognitiminds.com/offline-stores using this email address to start working.</p>`,
      });
    }
    res.status(201).json({ success: true, member });
  } catch (err) {
    res.status(403).json({ success: false, error: err.message });
  }
});

erpRouter.put('/team', async (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'team', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const b = req.body || {};

  try {
    const member = await erpStore.withLock('platform_memberships', async () => {
      const memberships = erpStore.getMemberships();
      const target = memberships.find((m) => m.id === b.id && m.store_id === sid);
      if (!target) throw new Error('Team member not found.');
      if (target.role_key === 'owner') throw new Error('Owner role cannot be modified.');

      if (b.status === 'active' && target.status === 'deactivated') {
        const activeAdditionalCount = memberships.filter(
          (m) => m.store_id === sid && m.role_key !== 'owner' && m.status !== 'deactivated'
        ).length;
        if (activeAdditionalCount >= 5) {
          throw new Error('Cannot reactivate: Maximum 5 additional team members already active.');
        }
      }

      if (b.role_key && ROLE_PERMISSION_PRESETS[b.role_key] && b.role_key !== 'owner') {
        target.role_key = b.role_key;
        target.role_label = b.role_label || ROLE_PERMISSION_PRESETS[b.role_key].label;
        if (!b.permissions) target.permissions = ROLE_PERMISSION_PRESETS[b.role_key].permissions;
      }
      if (b.permissions) target.permissions = b.permissions;
      if (b.status && ['invited', 'active', 'deactivated'].includes(b.status)) target.status = b.status;
      if (b.staff_password) {
        if (String(b.staff_password).length < 6) throw new Error('Staff password must be at least 6 characters.');
        target.password_hash = hashPassword(String(b.staff_password));
        target.needs_password_setup = false;
      } else if (b.action === 'reset_access') {
        target.access_reset_at = new Date().toISOString();
        target.needs_password_setup = true;
      }

      erpStore.saveMemberships(memberships);
      erpStore.appendAuditLog({
        store_id: sid,
        actor_id: ctx.actor.userId,
        actor_email: ctx.actor.email,
        actor_role: ctx.actor.membershipRole,
        action: 'team.update',
        entity_type: 'store_membership',
        entity_id: target.id,
        summary: `Updated team member ${target.full_name} (${target.role_label}, status: ${target.status})`,
      });
      return sanitizeMember(target);
    });
    res.json({ success: true, member });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// O. STORE SETTINGS & NOTIFICATIONS
erpRouter.get('/settings', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'settings', 'view');
  if (!ctx) return;
  res.json({
    success: true,
    settings: erpStore.getTenantTable(ctx.store.store_id, 'settings', erpStore.buildDefaultStoreSettings(ctx.store)),
  });
});

erpRouter.put('/settings', (req, res) => {
  const ctx = authorizeStoreAccess(req, res, 'settings', 'edit');
  if (!ctx) return;
  const sid = ctx.store.store_id;
  const current = erpStore.getTenantTable(sid, 'settings', erpStore.buildDefaultStoreSettings(ctx.store));
  const next = { ...current, ...(req.body || {}), store_id: sid, updated_at: new Date().toISOString() };
  erpStore.saveTenantTable(sid, 'settings', next);
  erpStore.appendAuditLog({
    store_id: sid,
    actor_id: ctx.actor.userId,
    actor_email: ctx.actor.email,
    actor_role: ctx.actor.membershipRole,
    action: 'settings.update',
    entity_type: 'store_settings',
    summary: `Updated store configuration & invoice/tax settings`,
  });
  res.json({ success: true, settings: next });
});

erpRouter.post('/notifications/read', (req, res) => {
  const actor = resolveActor(req);
  if (!actor) return res.status(401).json({ success: false, error: 'Unauthorized' });
  const list = erpStore.getNotifications();
  const id = req.body?.id;
  for (const n of list) {
    if ((!id || n.id === id) && (n.recipient_email?.toLowerCase() === actor.email.toLowerCase() || n.store_id === req.body?.store_id)) {
      n.is_read = true;
    }
  }
  erpStore.saveNotifications(list);
  res.json({ success: true });
});

// --- 4. SUPER ADMIN PLATFORM CONTROL PANEL ---
erpRouter.get('/admin/overview', (req, res) => {
  if (!isAdminAuthorized(req)) return res.status(403).json({ success: false, error: 'Super Admin privileges required.' });

  const stores = erpStore.getStores();
  const apps = erpStore.getApplications();
  const docs = erpStore.getDocuments().map(({ storage_filename, ...d }) => d);
  const memberships = erpStore.getMemberships();
  const plans = erpStore.getSubscriptions();
  const logs = erpStore.getAuditLogs().slice(0, 100);
  const adminNotifs = erpStore.getNotifications().filter((n) => n.recipient_scope === 'admin').slice(0, 40);

  let totalInvoices = 0;
  let totalProducts = 0;
  let totalTransactions = 0;
  for (const s of stores) {
    if (fs.existsSync(path.join(erpStore.tenantDir(s.store_id), 'invoices.json'))) {
      totalInvoices += erpStore.getTenantTable(s.store_id, 'invoices', []).length;
      totalProducts += erpStore.getTenantTable(s.store_id, 'products', []).length;
      totalTransactions +=
        erpStore.getTenantTable(s.store_id, 'payments', []).length +
        erpStore.getTenantTable(s.store_id, 'expenses', []).length +
        erpStore.getTenantTable(s.store_id, 'invoices', []).length;
    }
  }

  const storesWithCounts = stores.map((s) => ({
    ...s,
    teamCount: memberships.filter((m) => m.store_id === s.store_id && m.role_key !== 'owner' && m.status !== 'deactivated').length,
    documents: docs.filter((d) => d.store_id === s.store_id),
    application: apps.find((a) => a.store_id === s.store_id) || null,
  }));

  res.json({
    success: true,
    metrics: {
      totalStores: stores.length,
      approvedStores: stores.filter((s) => s.status === 'approved').length,
      pendingApplications: stores.filter((s) => ['pending', 'under_review', 'additional_info_required'].includes(s.status)).length,
      suspendedStores: stores.filter((s) => s.status === 'suspended').length,
      rejectedStores: stores.filter((s) => s.status === 'rejected').length,
      totalStoreOwners: new Set(stores.map((s) => s.owner_email)).size,
      totalTeamMembers: memberships.filter((m) => m.role_key !== 'owner' && m.status !== 'deactivated').length,
      totalInvoicesGenerated: totalInvoices,
      totalProductsListed: totalProducts,
      totalTransactionsRecorded: totalTransactions,
    },
    stores: storesWithCounts,
    applications: apps,
    plans,
    auditLogs: logs,
    notifications: adminNotifs,
  });
});

erpRouter.post('/admin/applications/decision', async (req, res) => {
  if (!isAdminAuthorized(req)) return res.status(403).json({ success: false, error: 'Admin access required.' });
  const b = req.body || {};
  const storeId = sanitizeId(b.store_id);
  const decision = b.decision;
  if (!['under_review', 'approved', 'rejected', 'additional_info_required', 'suspended'].includes(decision)) {
    return res.status(400).json({ success: false, error: 'Invalid decision status.' });
  }

  try {
    const updatedStore = await erpStore.withLock('platform_stores', async () => {
      const stores = erpStore.getStores();
      const apps = erpStore.getApplications();
      const store = stores.find((s) => s.store_id === storeId);
      if (!store) throw new Error('Store not found.');

      const nowIso = new Date().toISOString();
      const adminActor = String(b.admin_email || req.headers['x-erp-user-email'] || 'Super Admin');
      store.status = decision;
      store.updated_at = nowIso;
      if (decision === 'approved') {
        store.approved_by = adminActor;
        store.approved_at = nowIso;
        store.rejection_reason = '';
        store.additional_info_note = '';
        erpStore.ensureTenantInitialized(store);
      } else if (decision === 'rejected') {
        store.rejection_reason = b.reason || 'Application rejected during compliance verification.';
      } else if (decision === 'additional_info_required') {
        store.additional_info_note = b.reason || 'Please upload clear GST / business documents.';
      }

      const app = apps.find((a) => a.store_id === storeId);
      if (app) {
        app.status = decision;
        app.reviewer_admin_id = adminActor;
        app.reviewer_notes = b.reason || '';
        app.rejection_reason = store.rejection_reason || '';
        app.additional_info_request = store.additional_info_note || '';
        app.updated_at = nowIso;
        app.history.push({ status: decision, actor: adminActor, note: b.reason || '', timestamp: nowIso });
      }

      erpStore.saveStores(stores);
      erpStore.saveApplications(apps);

      const titles = {
        approved: `Store Approved! ${store.business_name} ERP Unlocked`,
        rejected: `Store Application Rejected — ${store.business_name}`,
        additional_info_required: `Additional Documents Required — ${store.business_name}`,
        under_review: `Application Under Review — ${store.business_name}`,
        suspended: `Store Suspended — ${store.business_name}`,
      };
      erpStore.addNotification({
        store_id: storeId,
        recipient_email: store.owner_email,
        recipient_scope: 'store',
        event_type: `store_${decision}`,
        title: titles[decision],
        message: b.reason || `Store status changed to ${decision.replace(/_/g, ' ').toUpperCase()}.`,
      });
      erpStore.appendAuditLog({
        store_id: storeId,
        actor_id: adminActor,
        actor_email: adminActor,
        actor_role: 'super_admin',
        action: `admin.store.${decision}`,
        entity_type: 'store',
        entity_id: storeId,
        summary: `Changed store "${store.business_name}" status to ${decision}${b.reason ? ` (${b.reason})` : ''}`,
      });
      return store;
    });

    const statusUpper = decision.replace(/_/g, ' ').toUpperCase();
    const intro =
      decision === 'approved'
        ? `<p>Dear <strong>${escHtml(updatedStore.owner_name)}</strong>,</p><p>Congratulations! Your Offline Store ERP registration has been <strong>APPROVED</strong> by Kogniti Minds Admin. Your Business ERP Dashboard is now unlocked.</p><p>Share your compulsory <strong>Store Code (${escHtml(updatedStore.store_code)})</strong> with your staff members for <strong>Store Staff Login</strong>.</p>`
        : `<p>Dear <strong>${escHtml(updatedStore.owner_name)}</strong>,</p><p>Your Offline Store registration status has been updated to: <strong>${escHtml(statusUpper)}</strong>.</p>`;
    const decHtml = buildStoreDetailsEmailHtml(updatedStore, `STORE STATUS: ${statusUpper}`, intro, b.reason || '');
    const emailSent = await sendErpEmail({
      to: updatedStore.owner_email,
      subject:
        decision === 'approved'
          ? `Approved! Offline Store ERP Active (${updatedStore.store_code}) — ${updatedStore.business_name}`
          : `Offline Store Status Update (${statusUpper}) — ${updatedStore.business_name}`,
      html: decHtml,
    });

    res.json({ success: true, emailSent, store: updatedStore });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

erpRouter.post('/admin/stores/configure', (req, res) => {
  if (!isAdminAuthorized(req)) return res.status(403).json({ success: false, error: 'Super Admin required.' });
  const b = req.body || {};
  const stores = erpStore.getStores();
  const store = stores.find((s) => s.store_id === sanitizeId(b.store_id));
  if (!store) return res.status(404).json({ success: false, error: 'Store not found.' });

  if (b.subscription_plan_id) store.subscription_plan_id = b.subscription_plan_id;
  if (b.custom_max_team_members !== undefined) store.custom_max_team_members = Math.min(5, Math.max(0, Number(b.custom_max_team_members)));
  if (b.custom_monthly_invoice_limit !== undefined) store.custom_monthly_invoice_limit = Number(b.custom_monthly_invoice_limit);
  if (b.custom_max_inventory_items !== undefined) store.custom_max_inventory_items = Number(b.custom_max_inventory_items);
  if (Array.isArray(b.enabled_modules)) store.enabled_modules = b.enabled_modules;
  store.updated_at = new Date().toISOString();
  erpStore.saveStores(stores);
  erpStore.appendAuditLog({
    store_id: store.store_id,
    actor_id: 'super_admin',
    actor_email: String(b.admin_email || 'admin'),
    actor_role: 'super_admin',
    action: 'admin.store.configure',
    entity_type: 'store',
    entity_id: store.store_id,
    summary: `Updated plan/limits/modules for ${store.business_name}`,
  });
  res.json({ success: true, store });
});

erpRouter.put('/admin/plans', (req, res) => {
  if (!isAdminAuthorized(req)) return res.status(403).json({ success: false, error: 'Super Admin required.' });
  const plans = erpStore.getSubscriptions();
  const b = req.body || {};
  const idx = plans.findIndex((p) => p.id === b.id);
  const cleanPlan = {
    ...b,
    maxTeamMembersPerStore: Math.min(5, Math.max(0, Number(b.maxTeamMembersPerStore ?? 5))),
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) plans[idx] = { ...plans[idx], ...cleanPlan };
  else plans.push(cleanPlan);
  erpStore.saveSubscriptions(plans);
  res.json({ success: true, plans });
});

erpRouter.get('/admin/store-analytics', (req, res) => {
  if (!isAdminAuthorized(req)) return res.status(403).json({ success: false, error: 'Super Admin required.' });
  const storeId = sanitizeId(req.query.storeId);
  const store = erpStore.getStores().find((s) => s.store_id === storeId);
  if (!store) return res.status(404).json({ success: false, error: 'Store not found.' });

  erpStore.ensureTenantInitialized(store);
  const invoices = erpStore.getTenantTable(storeId, 'invoices', []);
  const customers = erpStore.getTenantTable(storeId, 'customers', []);
  const products = erpStore.getTenantTable(storeId, 'products', []);
  const expenses = erpStore.getTenantTable(storeId, 'expenses', []);
  const payments = erpStore.getTenantTable(storeId, 'payments', []);

  // Mandatory audit log when Super Admin views individual store analytics
  erpStore.appendAuditLog({
    store_id: storeId,
    actor_id: 'super_admin',
    actor_email: String(req.headers['x-erp-user-email'] || 'super_admin'),
    actor_role: 'super_admin',
    action: 'admin.analytics.read',
    entity_type: 'store',
    entity_id: storeId,
    summary: `Audited read-only business analytics access for store "${store.business_name}"`,
  });

  res.json({
    success: true,
    analytics: {
      storeName: store.business_name,
      invoiceCount: invoices.length,
      totalSales: round2(invoices.filter((i) => i.payment_status !== 'cancelled').reduce((s, i) => s + (i.grand_total || 0), 0)),
      totalPaymentsReceived: round2(payments.reduce((s, p) => s + (p.amount_received || 0), 0)),
      totalExpenses: round2(expenses.reduce((s, e) => s + (e.total_amount || 0), 0)),
      customerCount: customers.length,
      productCount: products.length,
    },
  });
});

export default erpRouter;
