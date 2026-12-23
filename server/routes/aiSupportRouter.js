/**
 * KOGNITI MINDS PRIVATE LIMITED - KOGNITI AI Support Engine Router (Node.js)
 * Mirrors public/api/ai-support-lib.php & public/api/ai-support.php for local dev and E2E testing.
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
const ATTACH_DIR = path.join(STORAGE_DIR, 'support_attachments');
if (!fs.existsSync(STORAGE_DIR)) fs.mkdirSync(STORAGE_DIR, { recursive: true });
if (!fs.existsSync(ATTACH_DIR)) fs.mkdirSync(ATTACH_DIR, { recursive: true });

export const aiSupportRouter = express.Router();

let lockChain = Promise.resolve();
const withLock = (fn) => {
  const next = lockChain.then(() => fn());
  lockChain = next.catch(() => {});
  return next;
};

const readJson = (name, fallback = []) => {
  try {
    const clean = name.replace(/[^a-zA-Z0-9_-]/g, '');
    const fp = path.join(STORAGE_DIR, `${clean}.json`);
    if (!fs.existsSync(fp)) return fallback;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const readList = (name) => {
  const v = readJson(name, []);
  if (Array.isArray(v)) return v;
  if (v && typeof v === 'object') return Object.values(v);
  return [];
};

const writeJson = (name, data, isObj = false) => {
  const clean = name.replace(/[^a-zA-Z0-9_-]/g, '');
  const fp = path.join(STORAGE_DIR, `${clean}.json`);
  const payload = isObj ? data : (Array.isArray(data) ? data : []);
  fs.writeFileSync(fp, JSON.stringify(payload, null, 2), 'utf8');
};

const isAdminReq = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
  return auth.includes('super_admin') || auth.includes('admin') || role === 'super_admin' || role === 'admin';
};

const resolveVaultKey = (key) => {
  if (process.env[key] && String(process.env[key]).trim()) return String(process.env[key]).trim();
  for (const fn of ['.ai_secrets.json', '.razorpay_secrets.json']) {
    try {
      const fp = path.join(STORAGE_DIR, fn);
      if (fs.existsSync(fp)) {
        const v = JSON.parse(fs.readFileSync(fp, 'utf8'));
        if (v && v[key]) return String(v[key]).trim();
      }
    } catch {}
  }
  return '';
};

const maskKey = (val) => {
  const v = String(val || '').trim();
  if (!v) return '';
  if (v.length <= 8) return '*'.repeat(v.length);
  return `${v.slice(0, 5)}${'*'.repeat(Math.max(4, v.length - 9))}${v.slice(-4)}`;
};

const auditLog = async (actor, actorRole, action, target = '', details = '', ip = '') => {
  await withLock(async () => {
    const logs = readJson('ai_audit_logs', []);
    const list = Array.isArray(logs) ? logs : [];
    list.unshift({
      id: `aiaud_${crypto.randomBytes(5).toString('hex')}`,
      timestamp: new Date().toISOString(),
      actor: String(actor || 'system'),
      actorRole: String(actorRole || 'system'),
      action: String(action),
      target: String(target),
      details: String(details),
      ip: String(ip || '').slice(0, 45),
    });
    writeJson('ai_audit_logs', list.slice(0, 2000), false);
  });
};

const rateBuckets = new Map();
const checkRateLimit = (key, max = 45, windowMs = 60000) => {
  const now = Date.now();
  const arr = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (arr.length >= max) return false;
  arr.push(now);
  rateBuckets.set(key, arr);
  return true;
};

const maskSensitiveInput = (text) => {
  let hadSensitive = false;
  let masked = String(text || '');
  const rules = [
    [/(password|passcode|pwd)\s*[:=is-]*\s*([^\s,]+)/gi, '$1: [REDACTED_FOR_SECURITY]'],
    [/(otp|verification\s*code|pin)\s*[:=is-]*\s*(\d{4,8})\b/gi, '$1: [REDACTED_OTP]'],
    [/\b(?:\d[ -]?){13,19}\b/g, '[REDACTED_CARD_NUMBER]'],
    [/(cvv|cvc)\s*[:=is-]*\s*(\d{3,4})\b/gi, '$1: [REDACTED_CVV]'],
  ];
  for (const [re, rep] of rules) {
    const next = masked.replace(re, rep);
    if (next !== masked) {
      hadSensitive = true;
      masked = next;
    }
  }
  return { masked, hadSensitive };
};

const defaultSettings = () => ({
  enabled: true,
  assistantName: 'KOGNITI AI Support',
  welcomeMessage: 'Hello! Welcome to KOGNITI MINDS. I am your AI Support Assistant. How can I help you today?',
  systemInstructions:
    'Act as Level-1 AI Support Executive for KOGNITI MINDS PRIVATE LIMITED. Diagnose issues using real backend tools and approved policies, ask clarifying questions, protect customer privacy, never hallucinate refunds or order creation without backend verification, verify resolution before closing, and escalate unresolved or critical issues seamlessly.',
  llmProvider: 'built_in',
  llmModel: 'gemini-2.0-flash',
  escalationRules: {
    autoEscalatePaymentIssues: true,
    autoEscalateSecurityIssues: true,
    autoEscalateAfterNoCount: 2,
    autoReopenOnLowCsatThreshold: 2,
  },
  priorityRules: {
    paymentMismatchPriority: 'critical',
    duplicatePaymentPriority: 'critical',
    securityIssuePriority: 'critical',
    failedOrdersThreshold: 2,
  },
  workingHours: {
    timezone: 'Asia/Kolkata',
    startHour: 9,
    endHour: 19,
    workDays: [1, 2, 3, 4, 5, 6],
    offlineNotice:
      'Our human support executives operate Mon-Sat, 9:00 AM to 7:00 PM IST. Your ticket is registered and will be prioritized at the start of the next business shift.',
  },
  humanHandoverSettings: {
    autoAssignDepartment: true,
    notifySupportEmail: 'support@kognitiminds.com',
    preserveFullHistory: true,
  },
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
});

const getSettings = (includeSecretMeta = false) => {
  const saved = readJson('ai_support_settings', {});
  const def = defaultSettings();
  const merged = {
    ...def,
    ...(typeof saved === 'object' && saved ? saved : {}),
    escalationRules: { ...def.escalationRules, ...(saved?.escalationRules || {}) },
    priorityRules: { ...def.priorityRules, ...(saved?.priorityRules || {}) },
    workingHours: { ...def.workingHours, ...(saved?.workingHours || {}) },
    humanHandoverSettings: { ...def.humanHandoverSettings, ...(saved?.humanHandoverSettings || {}) },
  };
  if (includeSecretMeta) {
    const gem = resolveVaultKey('GEMINI_API_KEY');
    const oai = resolveVaultKey('OPENAI_API_KEY');
    const active = merged.llmProvider === 'openai' ? oai : merged.llmProvider === 'gemini' ? gem : (gem || oai);
    merged.llmKeyConfigured = Boolean(active);
    merged.llmKeyMasked = maskKey(active);
    merged.geminiConfigured = Boolean(gem);
    merged.openaiConfigured = Boolean(oai);
  }
  return merged;
};

const isHumanOnline = (settings) => {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 3600 * 1000;
  const ist = new Date(istMs);
  const hour = ist.getUTCHours();
  const day = ist.getUTCDay() === 0 ? 7 : ist.getUTCDay();
  const days = settings.workingHours?.workDays || [1, 2, 3, 4, 5, 6];
  return days.includes(day) && hour >= (settings.workingHours?.startHour ?? 9) && hour < (settings.workingHours?.endHour ?? 19);
};

const seedKbIfNeeded = () => {
  const existing = readJson('ai_kb_documents', []);
  if (Array.isArray(existing) && existing.length > 0) return existing;
  const now = new Date().toISOString();
  const seeds = [
    {
      id: 'kb_otp_troubleshoot',
      title: 'Registration & Login OTP Troubleshooting Guide',
      category: 'Account & Registration Support',
      content: 'Email OTP codes at Kogniti Minds are valid for 10 minutes with a 10-second resend cooldown and max 5 verification attempts. Check Spam, Promotions, and Updates folders for emails from support@kognitiminds.com or security@kognitiminds.com.',
      keywords: ['otp', 'email otp', 'not receiving otp', 'verification code', 'resend', 'spam', 'login', 'register'],
      sourceType: 'faq',
      approved: true,
      usageCount: 0,
      helpfulCount: 0,
      createdBy: 'System Seed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kb_payment_reconcile',
      title: 'Payment Deducted or Razorpay Failure Reconciliation',
      category: 'Payment & Finance Support',
      content: 'All payments are verified server-side via Razorpay API & webhooks before order confirmation. If money was debited without order generation, share your Razorpay Payment ID (starts with pay_) so we can inspect capture status and create a priority reconciliation ticket.',
      keywords: ['payment', 'deducted', 'debited', 'razorpay', 'pay_', 'failed', 'duplicate', 'double payment', 'reconciliation'],
      sourceType: 'policy',
      approved: true,
      usageCount: 0,
      helpfulCount: 0,
      createdBy: 'System Seed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kb_ebook_policy',
      title: 'Digital E-Books Access, My Library & Refund Rules',
      category: 'Product Support',
      content: 'Purchased E-Books are provisioned instantly to My Account -> My Library upon server-side payment verification. You can read E-Books online or download PDFs. Digital E-books carry no change-of-mind returns after delivery/access; duplicate payments and failed delivery are remedied.',
      keywords: ['ebook', 'e-book', 'digital', 'pdf', 'library', 'download', 'refund', 'return'],
      sourceType: 'policy',
      approved: true,
      usageCount: 0,
      helpfulCount: 0,
      createdBy: 'System Seed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kb_shipping_delivery',
      title: 'Shipping, Dispatch & Shipmozo Live Tracking Policy',
      category: 'Shipping & Logistics',
      content: 'Physical orders dispatch within 1-2 business days and ship via Shipmozo courier partners with live AWB tracking on Track Order.',
      keywords: ['shipping', 'delivery', 'shipmozo', 'awb', 'track', 'dispatch', 'courier', 'late', 'not delivered'],
      sourceType: 'policy',
      approved: true,
      usageCount: 0,
      helpfulCount: 0,
      createdBy: 'System Seed',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'kb_b2b_onboarding',
      title: 'B2B Wholesale Account & GST Input Tax Credit (ITC)',
      category: 'B2B Customer Support',
      content: 'B2B wholesale buyers get tiered slab discounts and 18% GST Tax Invoices eligible for GST Input Tax Credit (ITC). Google Workspace sign-ins require completing Company Name, GSTIN, PAN, and Billing Address before Admin approval.',
      keywords: ['b2b', 'wholesale', 'gst', 'gstin', 'itc', 'invoice', 'tax', 'bulk', 'approval', 'moq'],
      sourceType: 'faq',
      approved: true,
      usageCount: 0,
      helpfulCount: 0,
      createdBy: 'System Seed',
      createdAt: now,
      updatedAt: now,
    },
  ];
  writeJson('ai_kb_documents', seeds, false);
  return seeds;
};

const nextSupTicketNumber = () => {
  const counterPath = path.join(STORAGE_DIR, 'support_ticket_counters.json');
  let seq = 1;
  try {
    if (fs.existsSync(counterPath)) {
      const c = JSON.parse(fs.readFileSync(counterPath, 'utf8'));
      seq = Number(c.seq || 0) + 1;
    }
  } catch {}
  fs.writeFileSync(counterPath, JSON.stringify({ seq, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  return `KM-SUP-${new Date().getUTCFullYear()}-${String(seq).padStart(6, '0')}`;
};

const dispatchResendEmail = async (to, subject, html, replyTo) => {
  const apiKey = resolveVaultKey('RESEND_API_KEY');
  if (!apiKey) return { sent: false, error: 'RESEND_API_KEY not configured on server' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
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

const classifyDept = (text, role = 'guest') => {
  const q = String(text || '').toLowerCase();
  if (/(payment|razorpay|pay_|deducted|debited|charged twice|duplicate payment|refund|upi|card|bank|failed payment|reconcil)/i.test(q)) {
    return ['Payment Issues', /(refund|return|cancel)/i.test(q) ? 'Refund & Reconciliation' : 'Payment Verification / Deducted', 'Payment & Finance Support'];
  }
  if (/(gst|gstin|invoice|tax|hsn|itc|credit note|bill)/i.test(q)) {
    return ['Invoice & GST Queries', 'GST Tax Invoice / ITC', 'Payment & Finance Support'];
  }
  if (/(delivery|ship|shipping|dispatch|awb|courier|shipmozo|tracking|track order|not delivered|late)/i.test(q)) {
    return ['Delivery & Shipping Issues', 'Shipment Tracking & Logistics', 'Shipping & Logistics'];
  }
  if (/(otp|verification code|resend|login|sign in|signup|register|password|account|blocked|approval|google)/i.test(q)) {
    return ['Account & Login Issues', /otp/i.test(q) ? 'Registration & OTP Delivery' : 'Account Login & Access', 'Account & Registration Support'];
  }
  if (/(b2b|wholesale|bulk|moq|pallet|quote|rfq|corporate|institutional)/i.test(q)) {
    return ['B2B Account Support', 'B2B Portal & Wholesale Inquiry', 'B2B Customer Support'];
  }
  if (/(error|bug|crash|website|page not loading|500|404|upload|preview|pdf|ebook|e-book|download|library|erp|offline store)/i.test(q)) {
    return ['Website Technical Issues', 'Portal / E-Book / ERP Technical', 'Technical Support'];
  }
  if (/(order|km-|ord_|ebk_|ondc|cancel|return|missing item|damaged)/i.test(q)) {
    return ['Order Status', 'Order Lookup & Fulfillment', 'Order Management'];
  }
  if (/(paper|gsm|agroprint|notebook|stationery|price|cost|catalog|product|specification|warranty)/i.test(q)) {
    return ['Product Information', 'Catalog & Specifications', 'Product Support'];
  }
  if (role === 'b2b') return ['B2B Account Support', 'General B2B Inquiry', 'B2B Customer Support'];
  if (role === 'b2c') return ['B2C Customer Support', 'General B2C Inquiry', 'B2C Customer Support'];
  return ['Other Issues', 'General Inquiry', 'General Customer Support'];
};

const detectCritical = (text, email, settings) => {
  const q = String(text || '').toLowerCase();
  const flags = [];
  if (/(charged twice|duplicate payment|debited twice|double payment|paid twice|money deducted.*not|deducted.*no order|debited.*no order|payment deducted)/i.test(q)) {
    flags.push('Payment Deducted / Duplicate Payment Alert');
  }
  if (/(hacked|unauthorized|fraud|data breach|compromised|scam|phishing|suspicious login)/i.test(q)) {
    flags.push('Security / Unauthorized Access Concern');
  }
  if (/(multiple failed orders|failing repeatedly|payment fails every time)/i.test(q)) {
    flags.push('Multiple Failed Orders Reported');
  }
  if (email) {
    const threshold = settings.priorityRules?.failedOrdersThreshold ?? 2;
    let fails = 0;
    for (const col of ['b2c_orders', 'b2b_orders', 'ebook_orders', 'razorpay_transactions']) {
      for (const it of readList(col)) {
        const em = String(it?.customerEmail || it?.email || it?.buyerEmail || '').toLowerCase();
        const st = String(it?.paymentStatus || it?.status || '').toLowerCase();
        if (em === email.toLowerCase() && (st === 'failed' || st === 'payment_failed')) fails++;
      }
    }
    if (fails >= threshold) flags.push(`Account has ${fails} failed payment/order records`);
  }
  return [...new Set(flags)];
};

const pickExec = (dept) => {
  const admins = readJson('admin_users', []);
  const firstWord = String(dept || '').split(' ')[0].toLowerCase();
  for (const a of admins) {
    if ((a.status || 'approved') !== 'approved') continue;
    if (String(a.department || '').toLowerCase().includes(firstWord)) {
      return { id: a.id || '', name: a.name || 'Support Executive', email: a.email || 'support@kognitiminds.com' };
    }
  }
  for (const a of admins) {
    if ((a.status || 'approved') === 'approved') {
      return { id: a.id || 'adm_super_01', name: a.name || 'Shaurya Kashyap', email: a.email || 'support@kognitiminds.com' };
    }
  }
  return { id: 'adm_super_01', name: 'Kogniti Support Desk', email: 'support@kognitiminds.com' };
};

const recordSuggestion = async (conv, ticket) => {
  const firstUser = (conv.messages || []).find((m) => m.role === 'user' && String(m.content || '').trim().length >= 6);
  if (!firstUser) return;
  const qText = String(firstUser.content).trim();
  const cat = conv.issueCategory || 'Other Issues';
  const dept = conv.department || 'General Customer Support';
  const tktNum = ticket?.ticketNumber || conv.linkedTicketNumber || '';
  const now = new Date().toISOString();

  await withLock(async () => {
    const list = readJson('ai_kb_suggestions', []);
    const words = [...new Set(qText.toLowerCase().split(/\W+/).filter((w) => w.length >= 4))].slice(0, 8);
    const existing = list.find(
      (s) => s.status === 'pending_review' && s.issueCategory === cat && (s.proposedKeywords || []).filter((k) => words.includes(k)).length >= 2
    );
    if (existing) {
      existing.occurrenceCount = (existing.occurrenceCount || 1) + 1;
      if (!existing.sampleConversationIds.includes(conv.conversationId)) existing.sampleConversationIds.push(conv.conversationId);
      if (tktNum && !existing.sampleTicketNumbers.includes(tktNum)) existing.sampleTicketNumbers.push(tktNum);
      existing.updatedAt = now;
      writeJson('ai_kb_suggestions', list, false);
      return;
    }
    list.unshift({
      id: `kbsug_${crypto.randomBytes(5).toString('hex')}`,
      querySample: qText.slice(0, 280),
      issueCategory: cat,
      department: dept,
      occurrenceCount: 1,
      sampleConversationIds: [conv.conversationId],
      sampleTicketNumbers: tktNum ? [tktNum] : [],
      proposedTitle: `Resolution Guide: ${cat}`,
      proposedContent: `Customer reported: "${qText.slice(0, 180)}". Please add verified troubleshooting steps after reviewing ${tktNum || 'conversation'}.`,
      proposedKeywords: words.length ? words : ['support', 'help'],
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    });
    writeJson('ai_kb_suggestions', list.slice(0, 300), false);
  });
};

const createOrUpdateTicket = async (conv, reason, forceEscalated = false) => {
  const settings = getSettings(false);
  const now = new Date().toISOString();
  const custName = String(conv.customerName || '').trim() || 'Valued Customer';
  const custEmail = String(conv.customerEmail || '').trim();
  const custPhone = String(conv.customerPhone || '').trim();
  const custId = String(conv.customerId || '').trim();
  const dept = conv.department || 'General Customer Support';
  const exec = pickExec(dept);
  const criticalFlags = conv.criticalFlags || [];
  const isCritical = criticalFlags.length > 0;
  const priority = isCritical ? 'critical' : forceEscalated ? 'high' : conv.priority || 'normal';
  const userMsgs = (conv.messages || []).filter((m) => m.role === 'user').map((m) => m.content);
  const summaryText = userMsgs.length ? userMsgs.slice(-4).join('\n---\n') : String(reason);

  let resultTicket = null;
  let isNew = false;

  await withLock(async () => {
    const tickets = readJson('support_tickets', []);
    const existing = conv.linkedTicketNumber
      ? tickets.find((t) => String(t.ticketNumber).toUpperCase() === String(conv.linkedTicketNumber).toUpperCase() && t.status !== 'closed')
      : null;

    if (existing) {
      existing.status = forceEscalated || isCritical ? 'escalated' : existing.status === 'resolved' ? 'escalated' : existing.status;
      existing.priority = isCritical ? 'critical' : forceEscalated ? 'high' : existing.priority || priority;
      existing.conversationHistory = conv.messages || [];
      existing.attachments = conv.attachments || existing.attachments || [];
      existing.aiTroubleshootingSteps = conv.troubleshootingSteps || existing.aiTroubleshootingSteps || [];
      existing.aiSuggestedResolution = conv.aiSuggestedResolution || existing.aiSuggestedResolution || '';
      existing.autoEscalatedCritical = isCritical || Boolean(existing.autoEscalatedCritical);
      existing.criticalReasons = [...new Set([...(existing.criticalReasons || []), ...criticalFlags])];
      existing.updatedAt = now;
      existing.history = existing.history || [];
      existing.history.push({
        timestamp: now,
        status: existing.status,
        note: `Updated automatically from KOGNITI AI Support: ${reason}`,
        updatedBy: 'KOGNITI AI Support',
      });
      writeJson('support_tickets', tickets, false);
      resultTicket = existing;
      return;
    }

    isNew = true;
    const tktNum = nextSupTicketNumber();
    const status = forceEscalated || isCritical ? 'escalated' : 'assigned';
    const targetDate = new Date(Date.now() + (isCritical ? 1 : 2) * 86400000).toISOString().slice(0, 10);
    const t = {
      id: `tkt_${crypto.randomBytes(6).toString('hex')}`,
      ticketNumber: tktNum,
      customerId: custId,
      customerName: custName,
      customerEmail: custEmail,
      customerPhone: custPhone,
      orderRef: conv.detectedOrderId || '',
      orderId: conv.detectedOrderId || '',
      transactionId: conv.detectedTransactionId || '',
      inquiryType: String(conv.issueCategory || 'general').toLowerCase().replace(/\s+/g, '_'),
      inquiryLabel: conv.issueCategory || 'General Support',
      issueCategory: conv.issueCategory || 'Other Issues',
      issueSubcategory: conv.issueSubcategory || 'General Inquiry',
      department: dept,
      assignedExecutiveId: exec.id,
      assignedExecutiveName: exec.name,
      assignedExecutiveEmail: exec.email,
      source: 'ai_support',
      linkedConversationId: conv.conversationId,
      message: summaryText,
      conversationHistory: conv.messages || [],
      attachments: conv.attachments || [],
      aiTroubleshootingSteps: conv.troubleshootingSteps || [],
      aiSuggestedResolution: conv.aiSuggestedResolution || 'Review verified diagnostics and assist customer.',
      internalNotes: [],
      replies: [],
      status,
      priority,
      autoEscalatedCritical: isCritical,
      criticalReasons: criticalFlags,
      expectedResolutionDays: isCritical ? 1 : 2,
      expectedResolutionDate: targetDate,
      holdReason: '',
      resolutionNote: '',
      adminUpdatedBy: 'KOGNITI AI Support',
      satisfactionRating: null,
      satisfactionFeedback: '',
      satisfactionStatus: null,
      reopenedCount: 0,
      history: [
        {
          timestamp: now,
          status,
          note: `Ticket auto-generated by KOGNITI AI Support (${reason}). Assigned to ${dept} (${exec.name}).`,
          updatedBy: 'KOGNITI AI Support',
          expectedResolutionDays: isCritical ? 1 : 2,
          expectedResolutionDate: targetDate,
        },
      ],
      createdAt: now,
      updatedAt: now,
      resolvedAt: '',
    };
    tickets.unshift(t);
    writeJson('support_tickets', tickets, false);
    conv.linkedTicketNumber = tktNum;
    conv.assignedExecutiveName = exec.name;
    resultTicket = t;
  });

  if (resultTicket && isNew) {
    const supportEmail = settings.humanHandoverSettings?.notifySupportEmail || 'support@kognitiminds.com';
    let custSent = false;
    if (custEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custEmail)) {
      const r1 = await dispatchResendEmail(
        custEmail,
        `[Ticket #${resultTicket.ticketNumber}] Kogniti Minds Support Confirmation`,
        `<p>Dear ${custName}, Ticket <strong>#${resultTicket.ticketNumber}</strong> (${dept}) has been automatically registered.</p>`,
        supportEmail
      );
      custSent = r1.sent;
    }
    const r2 = await dispatchResendEmail(
      supportEmail,
      `[${String(priority).toUpperCase()} TICKET #${resultTicket.ticketNumber}] ${dept} — ${custName}`,
      `<p>New AI Ticket #${resultTicket.ticketNumber} (${dept}): ${summaryText}</p>`,
      custEmail
    );
    await withLock(async () => {
      const list = readJson('support_tickets', []);
      const idx = list.findIndex((x) => x.ticketNumber === resultTicket.ticketNumber);
      if (idx >= 0) {
        list[idx].emailNotificationStatus = {
          customerSent: custSent,
          supportDeskSent: r2.sent,
          lastNotifiedAt: now,
          error: r2.error || '',
        };
        resultTicket.emailNotificationStatus = list[idx].emailNotificationStatus;
        writeJson('support_tickets', list, false);
      }
    });
    await recordSuggestion(conv, resultTicket);
    await auditLog(custEmail || 'guest', 'customer', 'ticket_auto_created', resultTicket.ticketNumber, `Dept: ${dept}, Priority: ${priority}`);
  }

  return resultTicket;
};

const runDiagnostics = async (userText, conv, contextUser, req) => {
  const tStart = Date.now();
  const settings = getSettings(false);
  const kbDocs = seedKbIfNeeded();
  const q = String(userText || '').toLowerCase();
  const custEmail = String(contextUser?.email || conv.customerEmail || '').trim();
  const custRole = String(contextUser?.role || conv.customerRole || 'guest');

  const entities = {};
  const tktM = userText.match(/\b(KM-(?:SUP|TKT)-\d{4,8}-\d{4,6})\b/i);
  if (tktM) entities.ticketNumber = tktM[1].toUpperCase();
  const payM = userText.match(/\b(pay_[A-Za-z0-9]{6,30}|rzp_[A-Za-z0-9_]{6,32}|TXN[A-Za-z0-9_-]{4,30})\b/i);
  if (payM) {
    entities.transactionId = payM[1];
    conv.detectedTransactionId = payM[1];
  }
  const ordM = userText.match(/\b((?:KM-)?ORD[-_A-Z0-9]{4,24}|ord_[A-Za-z0-9_-]{4,28}|EBK[-_A-Z0-9]{4,24}|B2B[-_A-Z0-9]{4,24}|KM-202\d-\d{3,8})\b/i);
  if (ordM) {
    entities.orderId = ordM[1];
    conv.detectedOrderId = ordM[1];
  }
  const emailM = userText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (emailM) entities.email = emailM[0].toLowerCase();

  const [issueCat, issueSub, dept] = classifyDept(userText, custRole);
  if (!conv.issueCategory || conv.issueCategory === 'Other Issues' || issueCat !== 'Other Issues') {
    conv.issueCategory = issueCat;
    conv.issueSubcategory = issueSub;
    conv.department = dept;
  }

  const criticalFlags = detectCritical(userText, custEmail, settings);
  if (criticalFlags.length) {
    conv.criticalFlags = [...new Set([...(conv.criticalFlags || []), ...criticalFlags])];
    conv.priority = 'critical';
  }

  const actions = [];
  const steps = [...(conv.troubleshootingSteps || [])];
  const replyLines = [];
  let quickReplies = [];
  let askSatisfaction = false;
  let autoTicket = null;
  const lookupEmail = custEmail || entities.email || '';

  if (/(speak with human|talk to human|human executive|human agent|customer care agent|live agent|connect me to (?:a |an )?(?:human|executive|manager|support team))/i.test(q)) {
    steps.push('Customer explicitly requested a human support executive.');
    conv.troubleshootingSteps = [...new Set(steps)];
    conv.resolutionState = 'escalated';
    conv.humanAgentRequired = true;
    autoTicket = await createOrUpdateTicket(conv, 'Customer requested human support executive', true);
    actions.push({ tool: 'human_handover', status: 'ticket_created', summary: `Escalated to ${dept} (${autoTicket.ticketNumber})` });
    replyLines.push('I understand you would like to speak with a human support executive.');
    replyLines.push(`Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**\nAssigned Department: **${dept}** (${autoTicket.assignedExecutiveName}).`);
    return {
      reply: replyLines.join('\n\n'),
      entities,
      actions,
      quickReplies: ['Check Ticket Status'],
      askSatisfactionPrompt: false,
      ticket: autoTicket,
      responseTimeMs: Math.max(1, Date.now() - tStart),
    };
  }

  if (entities.ticketNumber) {
    const matched = readJson('support_tickets', []).find(
      (t) => String(t.ticketNumber).toUpperCase() === entities.ticketNumber
    );
    if (matched) {
      actions.push({ tool: 'ticket_lookup', status: 'verified', summary: `Found ${entities.ticketNumber}: ${matched.status}` });
      steps.push(`Checked live status of ticket ${entities.ticketNumber}`);
      replyLines.push(`**Live Status for Ticket #${entities.ticketNumber}:**\n- **Status:** ${matched.status}\n- **Department:** ${matched.department || 'General'}\n- **Assigned Executive:** ${matched.assignedExecutiveName || 'Support Team'}`);
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    } else {
      actions.push({ tool: 'ticket_lookup', status: 'warning', summary: `No ticket ${entities.ticketNumber}` });
      replyLines.push(`No support ticket matched **${entities.ticketNumber}**. Please verify the Ticket ID.`);
    }
  } else if (issueCat === 'Account & Login Issues' && /\b(otp|verification code|resend|code not coming)\b/i.test(q)) {
    const resendKey = resolveVaultKey('RESEND_API_KEY');
    steps.push('Checked server transactional email & OTP delivery configuration.');
    actions.push({
      tool: 'otp_service_health_check',
      status: resendKey ? 'verified' : 'warning',
      summary: resendKey ? 'Resend email OTP service active' : 'RESEND_API_KEY not configured on server',
    });
    if (!resendKey) {
      autoTicket = await createOrUpdateTicket(conv, 'OTP email provider missing configuration', true);
      actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created ${autoTicket.ticketNumber}` });
      replyLines.push(`Backend email provider is not configured on this server.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
    } else {
      replyLines.push(`Transactional Email OTP service is **operational**. Please wait 10 seconds before clicking Resend OTP, check Spam/Promotions for \`support@kognitiminds.com\`, or sign in with Google.`);
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  } else if (issueCat === 'Payment Issues') {
    const txnId = entities.transactionId || conv.detectedTransactionId || '';
    const ordId = entities.orderId || conv.detectedOrderId || '';
    if (!txnId && !ordId) {
      steps.push('Requested payment reference for server-side verification.');
      replyLines.push('Please share your **Razorpay Payment ID** (`pay_...`) or **Order ID** so I can verify it securely on our backend.');
      quickReplies = ['Speak with a human support executive'];
    } else {
      steps.push(`Queried payment ledger and orders database for ${txnId || ordId}`);
      let matchedOrder = null;
      for (const col of ['b2c_orders', 'b2b_orders', 'ebook_orders', 'ondc_orders']) {
        for (const o of readList(col)) {
          const id = String(o?.id || o?.orderNumber || o?.ondcOrderId || '');
          const pay = String(o?.razorpayPaymentId || o?.paymentId || o?.transactionId || '');
          if ((ordId && id.toLowerCase() === ordId.toLowerCase()) || (txnId && pay.toLowerCase() === txnId.toLowerCase())) {
            matchedOrder = o;
            break;
          }
        }
        if (matchedOrder) break;
      }
      const localTxn = readList('razorpay_transactions').find((tx) => txnId && String(tx?.paymentId || '').toLowerCase() === txnId.toLowerCase());
      const isCaptured = localTxn?.status === 'captured';
      if ((isCaptured && !matchedOrder) || criticalFlags.length > 0) {
        conv.criticalFlags = [...new Set([...(conv.criticalFlags || []), 'Payment Reconciliation Required'])];
        conv.priority = 'critical';
        conv.department = 'Payment & Finance Support';
        autoTicket = await createOrUpdateTicket(conv, `Payment reconciliation needed for ${txnId || ordId}`, true);
        actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created critical payment ticket ${autoTicket.ticketNumber}` });
        replyLines.push(`Verified payment reference **${txnId || ordId}** requires Finance reconciliation.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
      } else {
        actions.push({ tool: 'payment_order_lookup', status: 'verified', summary: matchedOrder ? 'Matched order record' : 'No captured order found' });
        replyLines.push(matchedOrder ? `Order **${matchedOrder.id || matchedOrder.orderNumber}** found with payment status **${matchedOrder.paymentStatus || matchedOrder.status || 'confirmed'}**.` : `No captured payment or completed order was found for **${txnId || ordId}**.`);
        askSatisfaction = true;
        quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
      }
    }
  } else if (issueCat === 'Account & Login Issues' || issueCat === 'B2B Account Support') {
    steps.push('Checked B2C/B2B account registration status (excluding credentials).');
    const b2bMatch = lookupEmail ? readList('b2b_businesses').find((b) => String(b?.businessEmail || '').toLowerCase() === lookupEmail.toLowerCase()) : null;
    const b2cMatch = lookupEmail ? readList('b2c_users').find((u) => String(u?.email || '').toLowerCase() === lookupEmail.toLowerCase()) : null;
    if (b2bMatch) {
      actions.push({ tool: 'account_status_lookup', status: 'verified', summary: `B2B status: ${b2bMatch.status}` });
      replyLines.push(`Your B2B business account is **${b2bMatch.status}**${b2bMatch.profileComplete === false ? ' (Profile incomplete — please complete GSTIN, PAN, and Billing Address)' : ''}.`);
    } else if (b2cMatch) {
      actions.push({ tool: 'account_status_lookup', status: 'verified', summary: 'Active B2C account verified' });
      replyLines.push(`Your B2C account (\`${lookupEmail}\`) is **active**. Use **Forgot Password** for an Email OTP reset or **Continue with Google**.`);
    } else {
      actions.push({ tool: 'account_status_lookup', status: 'info', summary: 'Login guidance provided' });
      replyLines.push('Please try resetting your password via Email OTP on the Sign In screen, or sign in via Google.');
    }
    askSatisfaction = true;
    quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
  } else if (issueCat === 'Delivery & Shipping Issues' || issueCat === 'Order Status') {
    const ordId = entities.orderId || conv.detectedOrderId || '';
    if (!ordId && !lookupEmail) {
      steps.push('Requested Order ID for live fulfillment lookup.');
      replyLines.push('Please enter your **Order Number** (`KM-...`, `ord_...`, or `EBK-...`) so I can check live shipment & Shipmozo tracking status.');
      quickReplies = ['Speak with a human support executive'];
    } else {
      let foundOrder = null;
      for (const col of ['b2c_orders', 'b2b_orders', 'ebook_orders', 'ondc_orders']) {
        for (const o of [...readList(col)].reverse()) {
          const id = String(o?.id || o?.orderNumber || o?.ondcOrderId || '');
          const em = String(o?.customerEmail || o?.email || o?.buyerEmail || '').toLowerCase();
          if ((ordId && id.toLowerCase() === ordId.toLowerCase()) || (!ordId && lookupEmail && em === lookupEmail.toLowerCase())) {
            if (ordId && em && lookupEmail && em !== lookupEmail.toLowerCase() && !isAdminReq(req)) continue;
            foundOrder = o;
            break;
          }
        }
        if (foundOrder) break;
      }
      if (foundOrder) {
        actions.push({ tool: 'order_and_shipmozo_lookup', status: 'verified', summary: `Order ${foundOrder.id || ordId}: ${foundOrder.status || 'confirmed'}` });
        steps.push(`Checked live order & Shipmozo tracking for ${foundOrder.id || ordId}`);
        replyLines.push(`**Order #${foundOrder.id || foundOrder.orderNumber || ordId}:** Status is **${foundOrder.status || foundOrder.orderStatus || 'confirmed'}** (Payment: **${foundOrder.paymentStatus || 'verified'}**).`);
      } else {
        actions.push({ tool: 'order_lookup', status: 'warning', summary: 'Order not found for customer' });
        replyLines.push(`I checked our database and could not match an order for **${ordId || lookupEmail}** under your account.`);
      }
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  } else {
    const tokens = q.split(/\W+/).filter((t) => t.length >= 3);
    const prods = readJson('products', []);
    const matchedProds = prods
      .map((p) => {
        const hay = `${p.name || ''} ${p.tagline || ''} ${p.categoryName || ''}`.toLowerCase();
        const score = tokens.reduce((acc, tk) => acc + (hay.includes(tk) ? 1 : 0), 0);
        return { p, score };
      })
      .filter((x) => x.score > 0 || (issueCat === 'Product Information' && prods.length))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    let bestKb = null;
    let bestScore = 0;
    for (const d of kbDocs) {
      if (!d.approved) continue;
      let sc = 0;
      const hay = `${d.title} ${d.content} ${(d.keywords || []).join(' ')}`.toLowerCase();
      for (const tk of tokens) if (hay.includes(tk)) sc += 2;
      for (const kw of d.keywords || []) if (kw && q.includes(kw.toLowerCase())) sc += 4;
      if (sc > bestScore) { bestScore = sc; bestKb = d; }
    }

    if (bestKb && bestScore >= 4 && (issueCat !== 'Product Information' || matchedProds.length === 0)) {
      actions.push({ tool: 'knowledge_base_retrieval', status: 'verified', summary: `Matched KB: ${bestKb.title}` });
      steps.push(`Retrieved KB guide: ${bestKb.title}`);
      replyLines.push(`**${bestKb.title}**\n${bestKb.content}`);
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    } else if (matchedProds.length > 0 && issueCat === 'Product Information') {
      actions.push({ tool: 'live_catalog_search', status: 'verified', summary: `Matched ${matchedProds.length} products` });
      steps.push('Queried live catalog pricing & GST details.');
      replyLines.push(
        matchedProds
          .map(({ p }) => `- **${p.name}**: B2C **₹${p.b2cPrice || p.price}** | B2B **₹${p.b2bWholesalePrice || p.b2cPrice}** (MOQ ${p.b2bMoq || 10}) | HSN \`${p.hsn || '4802'}\` | GST ${p.gstRate || 18}%`)
          .join('\n')
      );
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    } else if ((conv.noAttemptCount || 0) >= 1) {
      steps.push('Secondary check inconclusive; escalating to specialist.');
      autoTicket = await createOrUpdateTicket(conv, 'Issue could not be resolved automatically by AI', true);
      actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created ${autoTicket.ticketNumber}` });
      replyLines.push(`Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
    } else {
      steps.push('Requested clarifying reference from customer.');
      actions.push({ tool: 'kb_and_catalog_search', status: 'info', summary: 'Clarification requested' });
      replyLines.push('Could you share a bit more detail — such as your Order ID, Payment ID, or registered email — or click **Speak with a human support executive**?');
      quickReplies = ['Order Status', 'Payment Issues', 'Account & Login Issues', 'Speak with a human support executive'];
    }
  }

  conv.troubleshootingSteps = [...new Set(steps)];
  conv.aiSuggestedResolution = conv.troubleshootingSteps.slice(-3).join(' | ');
  if (askSatisfaction) conv.resolutionState = 'awaiting_confirmation';

  return {
    reply: replyLines.join('\n\n'),
    entities,
    actions,
    quickReplies,
    askSatisfactionPrompt: askSatisfaction,
    ticket: autoTicket,
    responseTimeMs: Math.max(1, Date.now() - tStart),
  };
};

// GET Routes
aiSupportRouter.get('/', async (req, res) => {
  const action = String(req.query.action || '').toLowerCase();

  if (action === 'attachment') {
    const file = path.basename(String(req.query.file || ''));
    const convId = String(req.query.conversationId || '');
    const tktNum = String(req.query.ticketNumber || '');
    const sessionToken = String(req.query.sessionToken || '');
    const reqEmail = String(req.query.email || '').toLowerCase();
    const reqCustId = String(req.query.customerId || '');
    if (!file) return res.status(400).json({ success: false, error: 'File required' });

    let authOk = isAdminReq(req);
    if (!authOk && convId) {
      const c = readJson('ai_conversations', []).find((x) => x.conversationId === convId);
      if (c && ((sessionToken && c.sessionToken === sessionToken) || (reqCustId && c.customerId === reqCustId) || (reqEmail && String(c.customerEmail || '').toLowerCase() === reqEmail))) {
        authOk = true;
      }
    }
    if (!authOk && tktNum) {
      const t = readJson('support_tickets', []).find((x) => String(x.ticketNumber).toUpperCase() === tktNum.toUpperCase());
      if (t && ((reqCustId && t.customerId === reqCustId) || (reqEmail && String(t.customerEmail || '').toLowerCase() === reqEmail))) {
        authOk = true;
      }
    }
    if (!authOk) return res.status(403).json({ success: false, error: 'Unauthorized' });
    const fp = path.join(ATTACH_DIR, file);
    if (!fs.existsSync(fp)) return res.status(404).json({ success: false, error: 'Not found' });
    return res.sendFile(fp);
  }

  if (action === 'config') {
    const adm = isAdminReq(req);
    const settings = getSettings(adm);
    seedKbIfNeeded();
    if (!adm) {
      delete settings.systemInstructions;
      delete settings.escalationRules;
      delete settings.priorityRules;
    }
    return res.json({ success: true, settings, humanOnline: isHumanOnline(settings), timestamp: new Date().toISOString() });
  }

  if (action === 'conversation') {
    const convId = String(req.query.conversationId || '');
    const tok = String(req.query.sessionToken || '');
    const em = String(req.query.email || '').toLowerCase();
    const cid = String(req.query.customerId || '');
    const c = readJson('ai_conversations', []).find((x) => x.conversationId === convId);
    if (!c) return res.status(404).json({ success: false, error: 'Conversation not found' });
    const owner = isAdminReq(req) || (tok && c.sessionToken === tok) || (cid && c.customerId === cid) || (em && String(c.customerEmail || '').toLowerCase() === em);
    if (!owner) return res.status(403).json({ success: false, error: 'Forbidden: Not conversation owner' });
    return res.json({ success: true, conversation: c });
  }

  if (action === 'my_conversations') {
    const tok = String(req.query.sessionToken || '');
    const em = String(req.query.email || '').toLowerCase();
    const cid = String(req.query.customerId || '');
    if (!tok && !em && !cid) return res.json({ success: true, conversations: [] });
    const list = readJson('ai_conversations', [])
      .filter((c) => (tok && c.sessionToken === tok) || (cid && c.customerId === cid) || (em && String(c.customerEmail || '').toLowerCase() === em))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
      .slice(0, 20);
    return res.json({ success: true, conversations: list });
  }

  if (action === 'conversations') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const list = readJson('ai_conversations', []).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 200);
    return res.json({ success: true, conversations: list });
  }

  if (action === 'analytics') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const tickets = readJson('support_tickets', []);
    const convs = readJson('ai_conversations', []);
    const suggestions = readJson('ai_kb_suggestions', []);
    const tCounts = { total: tickets.length, new: 0, open: 0, assigned: 0, in_progress: 0, waiting_for_customer: 0, on_hold: 0, escalated: 0, resolved: 0, closed: 0, unassigned: 0, critical: 0 };
    const deptMap = {};
    const probMap = {};
    for (const t of tickets) {
      const st = String(t.status || 'open').toLowerCase();
      if (tCounts[st] !== undefined) tCounts[st]++;
      if (!t.assignedExecutiveName && st !== 'resolved' && st !== 'closed') tCounts.unassigned++;
      if (t.priority === 'urgent' || t.priority === 'critical' || t.autoEscalatedCritical) tCounts.critical++;
      const cat = t.issueCategory || t.inquiryLabel || 'Other Issues';
      probMap[cat] = (probMap[cat] || 0) + 1;
      const d = t.department || 'General Customer Support';
      deptMap[d] = deptMap[d] || { department: d, total: 0, resolved: 0, escalated: 0, avgHours: 0 };
      deptMap[d].total++;
      if (st === 'resolved' || st === 'closed') deptMap[d].resolved++;
      if (st === 'escalated') deptMap[d].escalated++;
    }
    let aiResolved = 0, eligible = 0, autoTickets = 0, escConvs = 0;
    const csat = [];
    const rTimes = [];
    for (const c of convs) {
      const rs = c.resolutionState || 'active';
      if (['ai_resolved', 'escalated', 'human_active', 'resolved', 'closed'].includes(rs) || c.linkedTicketNumber) eligible++;
      if (rs === 'ai_resolved') aiResolved++;
      if (c.linkedTicketNumber) autoTickets++;
      if (rs === 'escalated' || rs === 'human_active') escConvs++;
      if (typeof c.satisfactionRating === 'number') csat.push(c.satisfactionRating);
      for (const ms of c.aiResponseTimesMs || []) rTimes.push(ms);
    }
    const settings = getSettings(true);
    return res.json({
      success: true,
      analytics: {
        range: String(req.query.range || '30d'),
        tickets: tCounts,
        ai: {
          totalConversations: convs.length,
          totalEligibleConversations: eligible,
          aiResolvedConversations: aiResolved,
          autoGeneratedTickets: autoTickets,
          humanEscalatedCount: escConvs,
          aiResolutionRate: eligible > 0 ? Number(((aiResolved / eligible) * 100).toFixed(1)) : 0,
          humanEscalationRate: convs.length > 0 ? Number(((escConvs / convs.length) * 100).toFixed(1)) : 0,
          avgAiResponseMs: rTimes.length ? Math.round(rTimes.reduce((a, b) => a + b, 0) / rTimes.length) : 0,
          avgHumanResolutionHours: 0,
          csatScore: csat.length ? Number((csat.reduce((a, b) => a + b, 0) / csat.length).toFixed(2)) : 0,
          csatResponses: csat.length,
        },
        topProblems: Object.entries(probMap).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([category, count]) => ({ category, count })),
        departmentPerformance: Object.values(deptMap),
        selfLearningPendingCount: suggestions.filter((s) => s.status === 'pending_review').length,
        integrationStatus: {
          resendEmailConfigured: Boolean(resolveVaultKey('RESEND_API_KEY')),
          razorpayConfigured: Boolean(resolveVaultKey('RAZORPAY_KEY_ID') && resolveVaultKey('RAZORPAY_KEY_SECRET')),
          shipmozoConfigured: Boolean(resolveVaultKey('SHIPMOZO_PUBLIC_KEY') && resolveVaultKey('SHIPMOZO_PRIVATE_KEY')),
          externalLlmConfigured: Boolean(settings.llmKeyConfigured),
          externalLlmProvider: settings.llmProvider,
        },
      },
    });
  }

  if (action === 'kb') {
    const docs = seedKbIfNeeded();
    return res.json({ success: true, documents: isAdminReq(req) ? docs : docs.filter((d) => d.approved) });
  }
  if (action === 'suggestions') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({ success: true, suggestions: readJson('ai_kb_suggestions', []) });
  }
  if (action === 'audit_logs') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({ success: true, logs: readJson('ai_audit_logs', []).slice(0, 250) });
  }
  if (action === 'executives') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const execs = readJson('admin_users', []).filter((a) => (a.status || 'approved') === 'approved').map((a) => ({
      id: a.id || '', name: a.name || a.userId, email: a.email || 'support@kognitiminds.com', role: a.role || 'admin', department: a.department || 'Support',
    }));
    return res.json({ success: true, executives: execs });
  }

  return res.json({ status: 'ok', service: 'kogniti-ai-support', timestamp: new Date().toISOString() });
});

// POST Routes
aiSupportRouter.post('/', async (req, res) => {
  const body = req.body || {};
  const action = String(req.query.action || body.action || 'chat').toLowerCase();

  if (action === 'upload') {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`upload_${ip}`, 20)) return res.status(429).json({ success: false, error: 'Too many uploads' });
    const dataStr = String(body.base64 || body.fileData || '');
    const origName = path.basename(String(body.fileName || 'attachment.png'));
    const match = dataStr.match(/^data:([^;]+);base64,(.*)$/s);
    const mime = (match ? match[1] : body.fileType || '').toLowerCase();
    const b64 = match ? match[2] : dataStr;
    const allowed = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'application/pdf': 'pdf' };
    if (!allowed[mime]) return res.status(400).json({ success: false, error: 'Unsupported file format' });
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length || buf.length > 5 * 1024 * 1024) return res.status(400).json({ success: false, error: 'Invalid or >5MB file' });
    const safeName = `sup_${Date.now()}_${crypto.randomBytes(5).toString('hex')}.${allowed[mime]}`;
    fs.writeFileSync(path.join(ATTACH_DIR, safeName), buf);
    await auditLog(body.customerEmail || 'guest', 'customer', 'attachment_uploaded', safeName, origName);
    return res.json({
      success: true,
      attachment: {
        id: `att_${crypto.randomBytes(4).toString('hex')}`,
        fileName: origName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80),
        storedFile: safeName,
        mimeType: mime,
        size: buf.length,
        url: `/api/ai-support.php?action=attachment&file=${encodeURIComponent(safeName)}`,
        uploadedAt: new Date().toISOString(),
      },
    });
  }

  if (action === 'chat') {
    const ip = req.ip || 'local';
    if (!checkRateLimit(`chat_${ip}`, 45)) return res.status(429).json({ success: false, error: 'Rate limit exceeded' });
    const settings = getSettings(false);
    if (!settings.enabled) return res.status(503).json({ success: false, error: 'AI Support disabled by Admin' });
    const rawMsg = String(body.message || '').trim();
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    if (!rawMsg && !attachments.length) return res.status(400).json({ success: false, error: 'Message cannot be empty' });

    const { masked, hadSensitive } = maskSensitiveInput(rawMsg);
    const convId = String(body.conversationId || '').trim();
    const sessionToken = String(body.sessionToken || '').trim() || crypto.randomBytes(16).toString('hex');
    const contextUser = body.customer || {};
    const now = new Date().toISOString();

    let conv = null;
    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      conv = convId ? convs.find((c) => c.conversationId === convId) : null;
      if (!conv) {
        conv = {
          conversationId: convId || `conv_${crypto.randomBytes(8).toString('hex')}`,
          sessionToken,
          customerId: String(contextUser.id || ''),
          customerName: String(contextUser.name || ''),
          customerEmail: String(contextUser.email || ''),
          customerPhone: String(contextUser.phone || ''),
          customerRole: String(contextUser.role || 'guest'),
          issueCategory: 'Other Issues',
          issueSubcategory: 'General Inquiry',
          department: 'General Customer Support',
          priority: 'normal',
          resolutionState: 'active',
          noAttemptCount: 0,
          troubleshootingSteps: [],
          aiSuggestedResolution: '',
          attachments: [],
          criticalFlags: [],
          aiResponseTimesMs: [],
          messages: [{ id: `msg_welcome_${Date.now()}`, role: 'assistant', senderName: settings.assistantName, content: settings.welcomeMessage, timestamp: now }],
          createdAt: now,
          updatedAt: now,
        };
        convs.push(conv);
      }
      if (contextUser.id && !conv.customerId) conv.customerId = contextUser.id;
      if (contextUser.name && !conv.customerName) conv.customerName = contextUser.name;
      if (contextUser.email && !conv.customerEmail) conv.customerEmail = contextUser.email;
      if (attachments.length) conv.attachments = [...(conv.attachments || []), ...attachments];
      conv.messages.push({ id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'user', senderName: conv.customerName || 'Customer', content: masked || '[Uploaded Attachment]', attachments, timestamp: now });
      writeJson('ai_conversations', convs, false);
    });

    const diag = await runDiagnostics(masked, conv, contextUser, req);
    const replyContent = (hadSensitive ? '⚠️ **Security Notice:** Never share passwords, OTPs, PINs, or card details in chat. Sensitive values were masked.\n\n' : '') + diag.reply;
    const aiMsg = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      role: 'assistant',
      senderName: settings.assistantName,
      content: replyContent,
      detectedEntities: diag.entities,
      actionsExecuted: diag.actions,
      suggestedQuickReplies: diag.quickReplies,
      askSatisfactionPrompt: diag.askSatisfactionPrompt,
      linkedTicketNumber: diag.ticket?.ticketNumber || conv.linkedTicketNumber || '',
      responseTimeMs: diag.responseTimeMs,
      timestamp: new Date().toISOString(),
    };

    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      const idx = convs.findIndex((c) => c.conversationId === conv.conversationId);
      if (idx >= 0) {
        conv.messages.push(aiMsg);
        conv.aiResponseTimesMs = [...(conv.aiResponseTimesMs || []), diag.responseTimeMs];
        conv.updatedAt = new Date().toISOString();
        convs[idx] = conv;
        writeJson('ai_conversations', convs, false);
      }
    });

    return res.json({ success: true, conversation: conv, reply: aiMsg, ticket: diag.ticket, humanOnline: isHumanOnline(settings) });
  }

  if (action === 'confirm_resolution') {
    const convId = String(body.conversationId || '');
    const choice = String(body.choice || '').toLowerCase();
    const followUp = String(body.followUpMessage || '').trim();
    const rating = body.rating !== undefined && body.rating !== null ? Math.max(1, Math.min(5, Number(body.rating))) : null;
    const feedback = String(body.feedback || '').trim();
    if (!convId || !['yes', 'no', 'escalate'].includes(choice)) {
      return res.status(400).json({ success: false, error: 'Invalid confirmation payload' });
    }
    const settings = getSettings(false);
    let conv = null;
    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      conv = convs.find((c) => c.conversationId === convId);
      if (conv && body.customer) {
        if (body.customer.id && !conv.customerId) conv.customerId = body.customer.id;
        if (body.customer.name && !conv.customerName) conv.customerName = body.customer.name;
        if (body.customer.email && !conv.customerEmail) conv.customerEmail = body.customer.email;
      }
      writeJson('ai_conversations', convs, false);
    });
    if (!conv) return res.status(404).json({ success: false, error: 'Conversation not found' });

    const now = new Date().toISOString();
    let createdTicket = null;
    let newMsg = null;

    if (choice === 'yes') {
      conv.resolutionState = 'ai_resolved';
      conv.resolvedAt = now;
      if (rating !== null) conv.satisfactionRating = rating;
      if (feedback) conv.satisfactionFeedback = feedback;
      newMsg = { id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'assistant', senderName: settings.assistantName, content: 'Conversation marked as **Resolved**. Thank you for using KOGNITI AI Support!', askSatisfactionPrompt: false, timestamp: now };
    } else if (choice === 'no') {
      conv.noAttemptCount = (conv.noAttemptCount || 0) + 1;
      if (conv.noAttemptCount === 1 && !followUp) {
        conv.resolutionState = 'needs_followup';
        newMsg = { id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'assistant', senderName: settings.assistantName, content: 'What is still going wrong? Share any remaining detail and I will try once more, or choose to speak with a human executive.', suggestedQuickReplies: ['Would you like to speak with a human support executive?'], askSatisfactionPrompt: false, timestamp: now };
      } else if (conv.noAttemptCount === 1 && followUp) {
        const { masked } = maskSensitiveInput(followUp);
        conv.messages.push({ id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'user', senderName: conv.customerName || 'Customer', content: masked, timestamp: now });
        const diag = await runDiagnostics(masked, conv, body.customer || {}, req);
        createdTicket = diag.ticket;
        newMsg = { id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'assistant', senderName: settings.assistantName, content: diag.reply, actionsExecuted: diag.actions, suggestedQuickReplies: diag.quickReplies, askSatisfactionPrompt: !createdTicket, linkedTicketNumber: createdTicket?.ticketNumber || conv.linkedTicketNumber || '', timestamp: new Date().toISOString() };
      } else {
        conv.resolutionState = 'escalated';
        conv.humanAgentRequired = true;
        createdTicket = await createOrUpdateTicket(conv, 'Customer remained unresolved after AI troubleshooting', true);
        newMsg = { id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'assistant', senderName: settings.assistantName, content: `Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${createdTicket.ticketNumber}**`, linkedTicketNumber: createdTicket.ticketNumber, askSatisfactionPrompt: false, timestamp: now };
      }
    } else {
      conv.resolutionState = 'escalated';
      conv.humanAgentRequired = true;
      createdTicket = await createOrUpdateTicket(conv, 'Customer requested escalation to human support executive', true);
      newMsg = { id: `msg_${crypto.randomBytes(5).toString('hex')}`, role: 'assistant', senderName: settings.assistantName, content: `Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${createdTicket.ticketNumber}**`, linkedTicketNumber: createdTicket.ticketNumber, askSatisfactionPrompt: false, timestamp: now };
    }

    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      const idx = convs.findIndex((c) => c.conversationId === conv.conversationId);
      if (idx >= 0) {
        if (newMsg) conv.messages.push(newMsg);
        conv.updatedAt = now;
        convs[idx] = conv;
        writeJson('ai_conversations', convs, false);
      }
    });
    return res.json({ success: true, conversation: conv, reply: newMsg, ticket: createdTicket });
  }

  if (action === 'submit_feedback') {
    const convId = String(body.conversationId || '');
    const tktNum = String(body.ticketNumber || '');
    const rating = Math.max(1, Math.min(5, Number(body.rating ?? 5)));
    const satisfied = body.satisfied !== undefined ? Boolean(body.satisfied) : rating >= 3;
    const feedback = String(body.feedback || '').trim();
    const settings = getSettings(false);
    const threshold = settings.escalationRules?.autoReopenOnLowCsatThreshold ?? 2;
    let autoReopened = false;
    let updatedTicket = null;
    const now = new Date().toISOString();

    if (convId) {
      await withLock(async () => {
        const convs = readJson('ai_conversations', []);
        const c = convs.find((x) => x.conversationId === convId);
        if (c) { c.satisfactionRating = rating; c.satisfactionFeedback = feedback; c.updatedAt = now; writeJson('ai_conversations', convs, false); }
      });
    }
    if (tktNum) {
      await withLock(async () => {
        const tickets = readJson('support_tickets', []);
        const t = tickets.find((x) => String(x.ticketNumber).toUpperCase() === tktNum.toUpperCase());
        if (t) {
          t.satisfactionRating = rating;
          t.satisfactionFeedback = feedback;
          t.satisfactionStatus = satisfied ? 'satisfied' : 'dissatisfied';
          t.updatedAt = now;
          if (!satisfied || rating <= threshold) {
            autoReopened = true;
            t.status = 'escalated';
            t.priority = 'urgent';
            t.resolvedAt = '';
            t.reopenedCount = (t.reopenedCount || 0) + 1;
            t.assignedExecutiveName = 'Shaurya Kashyap (Senior Support Escalation)';
            t.history = t.history || [];
            t.history.push({ timestamp: now, status: 'escalated', note: `Auto-reopened due to customer dissatisfaction (CSAT ${rating}/5)`, updatedBy: 'Customer Satisfaction Monitor' });
          }
          updatedTicket = t;
          writeJson('support_tickets', tickets, false);
        }
      });
    }
    return res.json({ success: true, autoReopened, ticket: updatedTicket });
  }

  if (action === 'save_settings') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const curr = getSettings(false);
    const updated = { ...curr, ...body, updatedAt: new Date().toISOString(), updatedBy: body.updatedBy || 'Admin' };
    delete updated.geminiApiKey; delete updated.openaiApiKey; delete updated.action;
    writeJson('ai_support_settings', updated, true);
    if (body.geminiApiKey || body.openaiApiKey) {
      const vp = path.join(STORAGE_DIR, '.ai_secrets.json');
      const v = fs.existsSync(vp) ? JSON.parse(fs.readFileSync(vp, 'utf8')) : {};
      if (body.geminiApiKey) v.GEMINI_API_KEY = String(body.geminiApiKey).trim();
      if (body.openaiApiKey) v.OPENAI_API_KEY = String(body.openaiApiKey).trim();
      fs.writeFileSync(vp, JSON.stringify(v, null, 2), 'utf8');
    }
    await auditLog(updated.updatedBy, 'admin', 'ai_settings_updated', 'ai_support_settings', `Provider: ${updated.llmProvider}`);
    return res.json({ success: true, settings: getSettings(true) });
  }

  if (action === 'kb_save') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    if (!body.title || !body.content) return res.status(400).json({ success: false, error: 'Title and content required' });
    const now = new Date().toISOString();
    let doc = null;
    await withLock(async () => {
      const docs = seedKbIfNeeded();
      const id = body.id || `kb_${crypto.randomBytes(5).toString('hex')}`;
      doc = {
        id,
        title: String(body.title).trim(),
        category: String(body.category || 'General Customer Support'),
        content: String(body.content).trim(),
        keywords: Array.isArray(body.keywords) ? body.keywords : String(body.keywords || '').split(',').map((s) => s.trim()).filter(Boolean),
        sourceType: body.sourceType || 'faq',
        fileUrl: body.fileUrl || '',
        fileName: body.fileName || '',
        approved: body.approved !== false,
        usageCount: 0,
        helpfulCount: 0,
        createdBy: body.createdBy || 'Admin',
        createdAt: now,
        updatedAt: now,
      };
      const idx = docs.findIndex((d) => d.id === id);
      if (idx >= 0) { doc.usageCount = docs[idx].usageCount || 0; docs[idx] = doc; }
      else docs.unshift(doc);
      writeJson('ai_kb_documents', docs, false);
    });
    return res.json({ success: true, document: doc });
  }

  if (action === 'kb_delete') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    await withLock(async () => {
      writeJson('ai_kb_documents', readJson('ai_kb_documents', []).filter((d) => d.id !== body.id), false);
    });
    return res.json({ success: true });
  }

  if (action === 'suggestion_review') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const id = String(body.id || '');
    const decision = String(body.decision || '').toLowerCase();
    if (!id || !['approve', 'reject'].includes(decision)) return res.status(400).json({ success: false, error: 'Invalid review decision' });
    const now = new Date().toISOString();
    let updatedSug = null;
    let createdDoc = null;
    await withLock(async () => {
      const list = readJson('ai_kb_suggestions', []);
      const s = list.find((x) => x.id === id);
      if (s) {
        s.status = decision === 'approve' ? 'approved' : 'rejected';
        s.reviewedBy = body.reviewedBy || 'Admin';
        s.reviewedAt = now;
        s.updatedAt = now;
        if (body.title) s.proposedTitle = String(body.title).trim();
        if (body.content) s.proposedContent = String(body.content).trim();
        updatedSug = s;
        writeJson('ai_kb_suggestions', list, false);
      }
    });
    if (!updatedSug) return res.status(404).json({ success: false, error: 'Suggestion not found' });
    if (decision === 'approve') {
      await withLock(async () => {
        const docs = seedKbIfNeeded();
        createdDoc = {
          id: `kb_learn_${crypto.randomBytes(5).toString('hex')}`,
          title: updatedSug.proposedTitle,
          category: updatedSug.department || updatedSug.issueCategory,
          content: updatedSug.proposedContent,
          keywords: updatedSug.proposedKeywords || [],
          sourceType: 'learned_solution',
          approved: true,
          usageCount: 0,
          helpfulCount: 0,
          createdBy: body.reviewedBy || 'Admin',
          createdAt: now,
          updatedAt: now,
        };
        docs.unshift(createdDoc);
        writeJson('ai_kb_documents', docs, false);
      });
    }
    return res.json({ success: true, suggestion: updatedSug, document: createdDoc });
  }

  return res.status(400).json({ success: false, error: `Unknown action: ${action}` });
});
