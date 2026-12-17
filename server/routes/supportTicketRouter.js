/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express Support Tickets Router
 * Mirrors public/api/support-tickets.php for local dev & E2E verification.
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

export const supportTicketRouter = express.Router();

let lockChain = Promise.resolve();
const withLock = (fn) => {
  const next = lockChain.then(() => fn());
  lockChain = next.catch(() => {});
  return next;
};

const TICKETS_FILE = path.join(STORAGE_DIR, 'support_tickets.json');
const COUNTER_FILE = path.join(STORAGE_DIR, 'support_ticket_counters.json');

const readTickets = () => {
  try {
    if (!fs.existsSync(TICKETS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(TICKETS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeTickets = (list) => {
  fs.writeFileSync(TICKETS_FILE, JSON.stringify(list, null, 2), 'utf8');
};

const nextTicketNumber = () => {
  let seq = 1;
  try {
    if (fs.existsSync(COUNTER_FILE)) {
      const c = JSON.parse(fs.readFileSync(COUNTER_FILE, 'utf8'));
      seq = Number(c.seq || 0) + 1;
    }
  } catch {}
  fs.writeFileSync(COUNTER_FILE, JSON.stringify({ seq, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  const d = new Date();
  const datePart = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  return `KM-TKT-${datePart}-${String(seq).padStart(4, '0')}`;
};

const mapInquiryLabel = (type) => {
  const map = {
    order_support: 'Order Status & Delivery Tracking',
    complaint: 'Product Quality / Complaint',
    cancellation: 'Cancellation & Refund Assistance',
    gst: 'GST Invoice / Tax Query',
    b2b_bulk: 'B2B Wholesale Quote & Volume Slabs',
    b2b_wholesale: 'B2B Wholesale / Institutional Quotation',
    ondc: 'ONDC Network Inquiry',
    product_specs: 'Product Specifications & Custom GSM',
    feedback: 'General Feedback & Suggestions',
    general: 'General Inquiry / Other',
  };
  return map[String(type || '').trim()] || String(type || 'General Support Inquiry');
};

const isAdminReq = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
  return auth.includes('super_admin') || auth.includes('admin') || role === 'super_admin' || role === 'admin';
};

const dispatchEmail = async (to, subject, html, replyTo) => {
  const apiKey = process.env.RESEND_API_KEY || '';
  if (!apiKey.trim()) {
    return { sent: false, error: 'RESEND_API_KEY not configured' };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || 'Kogniti Minds Support <support@kognitiminds.com>',
        to: [to],
        subject,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    });
    if (res.ok) return { sent: true, error: '' };
    const data = await res.json().catch(() => ({}));
    return { sent: false, error: data.message || `HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, error: err?.message || 'Fetch error' };
  }
};

const sanitizePublic = (t) => ({
  ticketNumber: t.ticketNumber,
  customerName: t.customerName,
  inquiryType: t.inquiryType,
  inquiryLabel: t.inquiryLabel,
  orderRef: t.orderRef || '',
  status: t.status,
  expectedResolutionDays: t.expectedResolutionDays ?? null,
  expectedResolutionDate: t.expectedResolutionDate || '',
  holdReason: t.holdReason || '',
  resolutionNote: t.resolutionNote || '',
  createdAt: t.createdAt,
  updatedAt: t.updatedAt,
  resolvedAt: t.resolvedAt || '',
  history: (Array.isArray(t.history) ? t.history : []).map((h) => ({
    timestamp: h.timestamp,
    status: h.status,
    note: h.note,
    expectedResolutionDays: h.expectedResolutionDays ?? null,
    expectedResolutionDate: h.expectedResolutionDate || '',
  })),
});

supportTicketRouter.get('/', async (req, res) => {
  const action = String(req.query.action || '').toLowerCase();
  if (action === 'track' || req.query.ticketNumber) {
    const q = String(req.query.ticketNumber || '').trim().toUpperCase();
    if (!q) return res.status(400).json({ success: false, error: 'Ticket Number is required' });
    const list = readTickets();
    const found = list.find((t) => String(t.ticketNumber || '').toUpperCase() === q);
    if (!found) return res.status(404).json({ success: false, error: `No support ticket found with number ${q}` });
    return res.json({ success: true, ticket: sanitizePublic(found) });
  }
  if (action === 'my_tickets') {
    const reqEmail = String(req.query.email || '').trim().toLowerCase();
    const reqCustId = String(req.query.customerId || '').trim();
    if (!reqEmail || !reqCustId) {
      return res.status(401).json({ success: false, error: 'Account login is required to view your support tickets.' });
    }
    const mine = readTickets()
      .filter((t) => String(t.customerEmail || '').toLowerCase() === reqEmail || (t.customerId && String(t.customerId) === reqCustId))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(sanitizePublic);
    return res.json({ success: true, tickets: mine });
  }
  if (action === 'list') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const list = readTickets().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return res.json({ success: true, tickets: list });
  }
  return res.json({ status: 'ok', service: 'kogniti-support-tickets', timestamp: new Date().toISOString() });
});

supportTicketRouter.post('/', async (req, res) => {
  const body = req.body || {};
  const action = String(req.query.action || body.action || 'create').toLowerCase();

  if (action === 'update') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const key = String(body.ticketNumber || body.id || '').trim();
    const valid = ['open', 'in_progress', 'on_hold', 'resolved', 'closed'];
    const status = String(body.status || '').toLowerCase();
    if (!key || !valid.includes(status)) {
      return res.status(400).json({ success: false, error: 'Valid ticketNumber and status are required' });
    }
    const updated = await withLock(async () => {
      const list = readTickets();
      const idx = list.findIndex((t) => t.ticketNumber.toLowerCase() === key.toLowerCase() || t.id === key);
      if (idx === -1) return null;
      const now = new Date().toISOString();
      const expDays = body.expectedResolutionDays !== undefined && body.expectedResolutionDays !== '' && body.expectedResolutionDays !== null
        ? Math.max(0, Number(body.expectedResolutionDays))
        : null;
      const expDate = String(body.expectedResolutionDate || '').trim();
      const holdReason = String(body.holdReason || '').trim();
      const resolutionNote = String(body.resolutionNote || '').trim();
      const t = { ...list[idx] };
      t.status = status;
      t.expectedResolutionDays = expDays;
      t.expectedResolutionDate = expDate;
      t.holdReason = holdReason;
      t.resolutionNote = resolutionNote;
      if (body.priority) t.priority = body.priority;
      t.adminUpdatedBy = String(body.adminUpdatedBy || 'Admin Support Desk');
      t.updatedAt = now;
      t.resolvedAt = status === 'resolved' || status === 'closed' ? (t.resolvedAt || now) : '';
      t.history = [...(t.history || []), {
        timestamp: now,
        status,
        note: resolutionNote || (holdReason ? `Hold: ${holdReason}` : `Status updated to ${status}`),
        updatedBy: t.adminUpdatedBy,
        expectedResolutionDays: expDays,
        expectedResolutionDate: expDate,
      }];
      list[idx] = t;
      writeTickets(list);
      return t;
    });
    if (!updated) return res.status(404).json({ success: false, error: 'Ticket not found' });
    let customerUpdateEmailSent = false;
    if (body.notifyCustomer !== false && updated.customerEmail) {
      const r = await dispatchEmail(
        updated.customerEmail,
        `[Ticket #${updated.ticketNumber}] Status Update: ${updated.status} — Kogniti Minds`,
        `<p>Dear ${updated.customerName}, your support ticket <strong>#${updated.ticketNumber}</strong> status is now <strong>${updated.status}</strong>.</p>`,
        'support@kognitiminds.com'
      );
      customerUpdateEmailSent = r.sent;
    }
    return res.json({ success: true, ticket: updated, customerUpdateEmailSent });
  }

  if (action === 'delete') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const key = String(body.ticketNumber || body.id || '').trim();
    await withLock(async () => {
      const filtered = readTickets().filter((t) => t.ticketNumber.toLowerCase() !== key.toLowerCase() && t.id !== key);
      writeTickets(filtered);
    });
    return res.json({ success: true });
  }

  const customerId = String(body.customerId || '').trim();
  const customerName = String(body.customerName || body.name || '').trim();
  const customerEmail = String(body.customerEmail || body.email || '').trim();
  const message = String(body.message || '').trim();
  if (!customerId && !isAdminReq(req)) {
    return res.status(401).json({
      success: false,
      error: 'Account login is compulsory before raising a support ticket. Please sign in or create an account.',
    });
  }
  if (!customerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || !message) {
    return res.status(400).json({ success: false, error: 'Valid Full Name, Email Address, and Detailed Message are required.' });
  }

  const newTicket = await withLock(async () => {
    const ticketNumber = nextTicketNumber();
    const now = new Date().toISOString();
    const inquiryType = String(body.inquiryType || 'order_support').trim();
    const t = {
      id: `tkt_${crypto.randomBytes(6).toString('hex')}`,
      ticketNumber,
      customerId,
      customerName,
      customerEmail,
      customerPhone: String(body.customerPhone || body.phone || '').trim(),
      orderRef: String(body.orderRef || body.orderNumber || '').trim(),
      inquiryType,
      inquiryLabel: mapInquiryLabel(inquiryType),
      message,
      status: 'open',
      priority: inquiryType === 'complaint' ? 'high' : 'normal',
      expectedResolutionDays: null,
      expectedResolutionDate: '',
      holdReason: '',
      resolutionNote: '',
      adminUpdatedBy: '',
      history: [{
        timestamp: now,
        status: 'open',
        note: 'Support ticket raised online by customer.',
        updatedBy: customerName,
        expectedResolutionDays: null,
        expectedResolutionDate: '',
      }],
      createdAt: now,
      updatedAt: now,
      resolvedAt: '',
    };
    const list = readTickets();
    list.unshift(t);
    writeTickets(list);
    return t;
  });

  const custMail = await dispatchEmail(
    customerEmail,
    `[Ticket #${newTicket.ticketNumber}] Support Request Received — Kogniti Minds`,
    `<p>Dear ${newTicket.customerName}, your Ticket Number is <strong>${newTicket.ticketNumber}</strong>.</p>`,
    'support@kognitiminds.com'
  );
  const deskMail = await dispatchEmail(
    'support@kognitiminds.com',
    `[NEW SUPPORT TICKET #${newTicket.ticketNumber}] ${newTicket.inquiryLabel} — ${newTicket.customerName}`,
    `<p>New Ticket #${newTicket.ticketNumber} from ${newTicket.customerName} (${newTicket.customerEmail}): ${newTicket.message}</p>`,
    customerEmail
  );

  newTicket.emailNotificationStatus = {
    customerSent: custMail.sent,
    supportDeskSent: deskMail.sent,
    lastNotifiedAt: new Date().toISOString(),
    error: [custMail.error, deskMail.error].filter(Boolean).join(' '),
  };

  return res.status(201).json({
    success: true,
    ticket: newTicket,
    emailNotificationStatus: newTicket.emailNotificationStatus,
  });
});
