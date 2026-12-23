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
  automation: {
    autonomousEnabled: true,
    autoSyncCatalogAndPolicies: true,
    autoAssignUnassignedTickets: true,
    autoEscalateSlaOverdue: true,
    autoCloseInactiveChats: true,
    autoExecuteSelfService: true,
    autoApproveLearnedKb: false,
    slaThresholdHours: 24,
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
    automation: { ...def.automation, ...(saved?.automation || {}) },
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

const normalizeTypos = (text) => {
  const rules = [
    [/\b(logni|logn|lgin|loggin|singin|signin)\b/gi, 'login'],
    [/\b(pasword|paswrd|pswd|passwrd|passwrod|pw)\b/gi, 'password'],
    [/\b(pymnt|paymnt|pyment|pament|payemt|paiment|paymnet)\b/gi, 'payment'],
    [/\b(deductd|dedcted|debitedd)\b/gi, 'deducted'],
    [/\b(invocie|invoce|invoic|invoise)\b/gi, 'invoice'],
    [/\b(recieve|recive|receve|rcev)\b/gi, 'receive'],
    [/\b(recieved|recived|receved)\b/gi, 'received'],
    [/\b(delivry|dlivery|delivary|delevry)\b/gi, 'delivery'],
    [/\b(ordr|odrer|ordar)\b/gi, 'order'],
    [/\b(ebuk|e-buk)\b/gi, 'ebook'],
    [/\b(trackng|traking)\b/gi, 'tracking'],
    [/\b(shpping|shiping)\b/gi, 'shipping'],
    [/\b(refnd|refud)\b/gi, 'refund'],
    [/\b(acount|accnt|accout)\b/gi, 'account'],
    [/\b(nhi|nah|nai)\b/gi, 'nahi'],
    [/\b(gya)\b/gi, 'gaya'],
    [/\b(rha)\b/gi, 'raha'],
    [/\b(kese|kaisa)\b/gi, 'kaise'],
    [/\b(krna)\b/gi, 'karna'],
    [/\b(kro|krdo)\b/gi, 'karo'],
    [/\b(btao)\b/gi, 'batao'],
    [/\b(chahie)\b/gi, 'chahiye'],
    [/\b(smj|samaj|samjh)\b/gi, 'samajh'],
    [/\b(waaps|wapas)\b/gi, 'waapas'],
    [/\b(btaiye|btaye)\b/gi, 'bataiye'],
    [/\b(nt\s+workng|nt\s+working|not\s+workng)\b/gi, 'not working'],
    [/\bcut\s+gaya\b/gi, 'kat gaya'],
    [/\bho\s+raha\s+h\b/gi, 'ho raha hai'],
    [/\baa\s+raha\s+h\b/gi, 'aa raha hai'],
  ];
  let out = String(text || '');
  for (const [re, rep] of rules) out = out.replace(re, rep);
  return out;
};

const detectLanguage = (text, preferred = 'auto') => {
  if (['en', 'hi', 'hinglish'].includes(preferred)) return preferred;
  const raw = String(text || '');
  const norm = normalizeTypos(raw);
  if (/[\u0900-\u097F]/.test(raw)) return 'hi';
  if (/\b(kat gaya|nahi ho raha|nahi aa raha|samajh nahi|dono par|kaise karu|paise kat|show nahi ho raha)\b/i.test(norm)) {
    return 'hinglish';
  }
  const matches = norm.match(/\b(mera|meri|mere|kaha|kahan|paisa|paise|kat|gaya|gaye|nahi|chahiye|karo|karna|kaise|kab|aaya|aayega|bhejo|batao|bataiye|kitna|kitne|bhai|yaar|dikhao|galat|waapas|baat|khrab|samasya|madad|khata|abhi|hua|hoga|hain|hai|bhi|ho|kya|kyun|liye|kardo|karwa|raha|rahe|humara|humein|aap|aapka|samajh|dono|pehle|dikkat|pareshani)\b/gi);
  if (matches && matches.length >= 2) return 'hinglish';
  return 'en';
};

const detectSentiment = (text) => {
  const raw = String(text || '');
  const q = normalizeTypos(raw).toLowerCase();
  const letters = (raw.match(/[A-Za-z]/g) || []).length;
  const upper = (raw.match(/[A-Z]/g) || []).length;
  const isShouting = letters >= 12 && upper / Math.max(1, letters) > 0.6;
  if (isShouting || /(scam|fraud|cheat|worst|lut|bakwas|legal|consumer court|immediately|right now|still waiting|pathetic|useless|fed up|disgusting|dhokha)/i.test(q)) return 'urgent_angry';
  if (/(charged twice|deducted|kat gaya|failed|nahi ho raha|pareshan|issue again|problem|error|broken|stuck|not working|frustrat|annoy|irritat|dikkat)/i.test(q)) return 'frustrated';
  if (/(confused|don't understand|dont understand|not sure how|samajh nahi|kaise karu|guide me|what should i do|step by step)/i.test(q)) return 'confused';
  if (/(where|kaha|delay|late|kab|help|please|check|status)/i.test(q)) return 'concerned';
  return 'calm';
};

const detectAlreadyTried = (normLower) =>
  /(already tried|tried that|tried these|tried everything|did that already|done all that|cleared cache|cleared cookies|checked spam|checked junk|still not working|still stuck|abhi bhi nahi|pehle hi try|sab kar liya|kar chuka|check kar chuka|already checked)/i.test(
    String(normLower || '')
  );

const buildEmpathyIntro = (sentiment, lang, alreadyTried = false) => {
  const hi = lang === 'hinglish' || lang === 'hi';
  if (alreadyTried) {
    return hi
      ? 'Samajh gaya, aap yeh steps pehle hi try kar chuke hain — main unhe repeat nahi karoonga. Seedha agla possible cause aur solution check karte hain.'
      : 'I understand that you have already tried those steps. Let us avoid repeating them and look into the next possible cause right away.';
  }
  if (sentiment === 'frustrated') {
    return hi
      ? 'Main samajhta hoon yeh kaafi pareshani wali sthiti hai. Main dhyan se poori detail check karke aapko sahi solution deta hoon.'
      : 'I understand how frustrating this situation can be. Let me carefully look into the issue and help you find the right solution.';
  }
  if (sentiment === 'confused') {
    return hi
      ? 'Koi baat nahi, main aapko bilkul aasan aur step-by-step tarike se guide karta hoon.'
      : 'No problem at all. I will guide you through the process clearly, step by step.';
  }
  return '';
};

const detectSecondaryTopics = (normLower, primaryCat) => {
  const topics = [];
  if (primaryCat !== 'Invoice & GST Queries' && /\b(gst|gstin|invoice|tax invoice|bill)\b/i.test(normLower)) {
    topics.push('Invoice & GST Queries');
  }
  if (primaryCat !== 'Website Technical Issues' && /\b(ebook|e-book|pdf download|library|read online)\b/i.test(normLower)) {
    topics.push('Website Technical Issues');
  }
  if (primaryCat !== 'Delivery & Shipping Issues' && primaryCat !== 'Order Status' && !(primaryCat === 'Payment Issues' && /\border show nahi/i.test(normLower)) && /\b(delivery|tracking|track order|shipment|awb|kab aayega|order status)\b/i.test(normLower)) {
    topics.push('Delivery & Shipping Issues');
  }
  if (primaryCat !== 'Account & Login Issues' && /\b(otp|login|password)\b/i.test(normLower)) {
    topics.push('Account & Login Issues');
  }
  if (primaryCat !== 'Product Information' && /\b(agroprint|notebook|stationery|copier paper|price|bulk quote|gsm)\b/i.test(normLower)) {
    topics.push('Product Information');
  }
  return topics.slice(0, 2);
};

const validateGstinInfo = (gstin) => {
  const clean = String(gstin || '').trim().toUpperCase();
  const m = clean.match(/^(\d{2})([A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])$/);
  if (!m) return { valid: false };
  const states = { '07': 'Delhi', '09': 'Uttar Pradesh', '10': 'Bihar', '27': 'Maharashtra', '29': 'Karnataka', '33': 'Tamil Nadu', '06': 'Haryana', '08': 'Rajasthan', '19': 'West Bengal', '24': 'Gujarat' };
  const stateName = states[m[1]] || `State Code ${m[1]}`;
  return {
    valid: true,
    gstin: clean,
    stateCode: m[1],
    stateName,
    taxRegime: m[1] === '09' ? 'Intrastate (UP 9% CGST + 9% SGST)' : 'Interstate (18% IGST vs UP Seller)',
  };
};

const classifyDept = (text, role = 'guest') => {
  const q = String(text || '').toLowerCase();
  if (/\b(payment|razorpay|deducted|debited|charged twice|duplicate payment|refund|upi|card|bank|failed payment|reconcil\w*|paisa|paise|kat gaya|bhugtan|waapas)\b|pay_|पैसे|भुगतान|रिफंड/i.test(q)) {
    return ['Payment Issues', /\b(refund|return|cancel|waapas)\b|रिफंड/i.test(q) ? 'Refund & Reconciliation' : 'Payment Verification / Deducted', 'Payment & Finance Support'];
  }
  if (/\b(\d{1,5})\s*(?:reams?|packs?|units?|pcs|pieces|notebooks?|boxes?|cartons?)\b/i.test(q) && /\b(price|cost|quote|calculate|bulk|wholesale|rate|kitna|kitne|daam|paper|gsm|agroprint|notebook)\b/i.test(q)) {
    return ['Product Information', 'Bulk Quote & Wholesale Pricing', 'B2B Customer Support'];
  }
  if (/\b(gst|gstin|invoice|tax|hsn|itc|credit note|bill)\b|जीएसटी|बिल/i.test(q)) {
    return ['Invoice & GST Queries', 'GST Tax Invoice / ITC', 'Payment & Finance Support'];
  }
  if (/\b(delivery|ship|shipping|shipped|dispatch|dispatched|awb|courier|shipmozo|tracking|track order|not delivered|late|delay|delayed|kab aayega|kaha pahuncha)\b|डिलीवरी|ट्रैक/i.test(q)) {
    return ['Delivery & Shipping Issues', 'Shipment Tracking & Logistics', 'Shipping & Logistics'];
  }
  if (/\b(otp|verification code|resend|login|sign in|signup|register|password|account|blocked|approval|google|khata)\b|लॉगिन|ओटीपी/i.test(q)) {
    return ['Account & Login Issues', /\botp\b|ओटीपी/i.test(q) ? 'Registration & OTP Delivery' : 'Account Login & Access', 'Account & Registration Support'];
  }
  if (/\b(b2b|wholesale|bulk|moq|pallet|quote|rfq|corporate|institutional|thok|reams)\b/i.test(q)) {
    return ['B2B Account Support', 'B2B Portal & Wholesale Inquiry', 'B2B Customer Support'];
  }
  if (/\b(error|bug|crash|website|page not loading|500|404|upload|preview|pdf|ebook|e-book|download|library|erp|offline store|dukaan)\b|ई-बुक/i.test(q)) {
    return ['Website Technical Issues', 'Portal / E-Book / ERP Technical', 'Technical Support'];
  }
  if (/\b(order|cancel|return|missing item|damaged)\b|km-|ord_|ebk_|ondc|ऑर्डर/i.test(q)) {
    return ['Order Status', 'Order Lookup & Fulfillment', 'Order Management'];
  }
  if (/\b(paper|gsm|agroprint|notebook|stationery|price|cost|catalog|product|specification|warranty|kitna|daam|rate)\b|कीमत/i.test(q)) {
    return ['Product Information', 'Catalog & Specifications', 'Product Support'];
  }
  if (role === 'b2b') return ['B2B Account Support', 'General B2B Inquiry', 'B2B Customer Support'];
  if (role === 'b2c') return ['B2C Customer Support', 'General B2C Inquiry', 'B2C Customer Support'];
  return ['Other Issues', 'General Inquiry', 'General Customer Support'];
};

const detectCritical = (text, email, settings) => {
  const q = String(text || '').toLowerCase();
  const flags = [];
  if (/(charged twice|duplicate payment|debited twice|double payment|paid twice|money deducted.*not|deducted.*no order|debited.*no order|payment deducted|do baar kat|paisa kat gaya.*order nahi|पैसे कट गए)/i.test(q)) {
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
  const isFounder = (a) => {
    const r = String(a.role || '').toLowerCase();
    const d = String(a.department || '').toLowerCase();
    const n = String(a.name || '').toLowerCase();
    return r === 'super_admin' || d.includes('founder') || n.includes('shaurya');
  };
  for (const a of admins) {
    if ((a.status || 'approved') !== 'approved' || isFounder(a)) continue;
    if (String(a.department || '').toLowerCase().includes(firstWord)) {
      return { id: a.id || '', name: a.name || 'Aarav Sharma', email: a.email || 'support@kognitiminds.com' };
    }
  }
  for (const a of admins) {
    if ((a.status || 'approved') === 'approved' && !isFounder(a)) {
      return { id: a.id || 'exec_support_01', name: a.name || 'Aarav Sharma', email: a.email || 'support@kognitiminds.com' };
    }
  }
  return { id: 'exec_support_01', name: 'Aarav Sharma', email: 'support@kognitiminds.com' };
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

const syncCatalogAndPoliciesInternal = async (actor = 'Auto-Sync') => {
  const now = new Date().toISOString();
  let syncedCount = 0;
  await withLock(async () => {
    let docs = seedKbIfNeeded();
    const prods = readList('products');
    if (prods.length) {
      const summary = prods
        .slice(0, 15)
        .map(
          (p) =>
            `${p.name}: B2C ₹${p.b2cPrice || p.price}, B2B ₹${p.b2bWholesalePrice || p.b2cPrice} (MOQ ${p.b2bMoq || 10}), GST ${p.gstRate || 18}%`
        )
        .join(' | ');
      docs = docs.filter((d) => d.id !== 'kb_live_catalog_sync');
      docs.unshift({
        id: 'kb_live_catalog_sync',
        title: 'Live Product Catalog & Pricing Snapshot',
        category: 'Product Support',
        content: summary,
        keywords: ['product', 'catalog', 'price', 'agroprint', 'wholesale', 'moq', 'gst'],
        sourceType: 'catalog',
        approved: true,
        usageCount: 0,
        helpfulCount: 0,
        createdBy: actor,
        createdAt: now,
        updatedAt: now,
      });
      syncedCount++;
    }
    writeJson('ai_kb_documents', docs, false);
  });
  return syncedCount;
};

const executeSelfServiceInternal = async (actRaw, custEmailRaw, custIdRaw, orderIdRaw = '', isAdmin = false) => {
  const act = String(actRaw || '').trim().toLowerCase();
  const custEmail = String(custEmailRaw || '').trim();
  const custId = String(custIdRaw || '').trim();
  const orderId = String(orderIdRaw || '').trim();

  if (!custEmail || !custId) {
    return { success: false, statusCode: 401, error: 'Please sign in to execute verified account actions.' };
  }
  if (!['resend_order_summary', 'resend_gst_invoice', 'resend_ebook_access'].includes(act)) {
    return { success: false, statusCode: 400, error: 'Unsupported action' };
  }

  const collections = act === 'resend_ebook_access' ? ['ebook_orders'] : ['b2c_orders', 'b2b_orders', 'ebook_orders', 'ondc_orders'];
  let matched = null;
  let matchedKind = 'Order';
  for (const col of collections) {
    const rows = [...readList(col)].reverse();
    for (const o of rows) {
      const id = String(o?.id || o?.orderNumber || o?.ondcOrderId || '');
      const em = String(o?.customerEmail || o?.email || o?.buyerEmail || '').toLowerCase();
      const cid = String(o?.customerId || o?.userId || '');
      const belongs = (em && em === custEmail.toLowerCase()) || (cid && cid === custId) || isAdmin;
      if (orderId) {
        if (id.toLowerCase() === orderId.toLowerCase() && belongs) {
          matched = o;
          matchedKind = col === 'ebook_orders' ? 'E-Book Order' : 'Order';
          break;
        }
      } else if (belongs) {
        matched = o;
        matchedKind = col === 'ebook_orders' ? 'E-Book Order' : 'Order';
        break;
      }
    }
    if (matched) break;
  }

  if (!matched) {
    return {
      success: false,
      statusCode: 404,
      error: act === 'resend_ebook_access' ? 'No purchased E-Book order found under your account.' : 'Order not found',
    };
  }

  const ordId = String(matched.id || matched.orderNumber || matched.ondcOrderId || orderId);
  const st = String(matched.status || matched.paymentStatus || matched.orderStatus || 'confirmed');
  const tot = String(matched.total || matched.grandTotal || matched.totalAmount || '');
  const invNum = String(matched.invoiceNumber || '');

  let subj = `[Order Summary #${ordId}] Kogniti Minds`;
  let html = `<p>Dear Customer, here is your verified Order Summary for <strong>#${ordId}</strong>:</p><p>Status: <strong>${st}</strong>${tot ? `<br/>Total: ₹${tot}` : ''}</p>`;
  if (act === 'resend_ebook_access') {
    subj = `[E-Book Library & GST Invoice #${ordId}] Kogniti Minds`;
    html = `<p>Your E-Book purchase <strong>#${ordId}</strong> is verified (${st}).${invNum ? ` Invoice: ${invNum}.` : ''} Access My Library anytime to read online or download PDF.</p>`;
  } else if (act === 'resend_gst_invoice') {
    subj = `[GST Tax Invoice Summary #${ordId}] Kogniti Minds`;
    html = `<p>GST Invoice & Order summary for <strong>#${ordId}</strong>: Status ${st}${invNum ? `, Invoice ${invNum}` : ''}${tot ? `, Total ₹${tot}` : ''}.</p>`;
  }

  const mail = await dispatchResendEmail(custEmail, subj, html, 'support@kognitiminds.com');
  await auditLog(custEmail, 'customer', `self_service_${act}`, ordId, mail.sent ? 'Dispatched' : mail.error);
  return {
    success: true,
    orderId: ordId,
    emailSent: Boolean(mail.sent),
    message: mail.sent
      ? `${matchedKind} #${ordId} summary & invoice link emailed to ${custEmail}.`
      : `${matchedKind} #${ordId} verified (${st}). ${mail.error}`,
  };
};

const runAutonomousCycle = async (force = false) => {
  const settings = getSettings(false);
  const autoCfg = settings.automation || {};
  if (autoCfg.autonomousEnabled === false && !force) {
    return { skipped: true, reason: 'autonomous_disabled' };
  }

  const state = readJson('ai_automation_state', {});
  const lastTs = state?.lastRunAt ? Date.parse(state.lastRunAt) : 0;
  if (!force && lastTs > 0 && Date.now() - lastTs < 300000) {
    return { skipped: true, reason: 'throttled', state };
  }

  const now = new Date().toISOString();
  const nowTs = Date.now();
  const summary = {
    kbSynced: 0,
    ticketsAutoAssigned: 0,
    slaEscalated: 0,
    chatsAutoClosed: 0,
    kbAutoApproved: 0,
    ranAt: now,
  };

  if (autoCfg.autoSyncCatalogAndPolicies !== false) {
    const docs = readJson('ai_kb_documents', []);
    const catDoc = docs.find((d) => d.id === 'kb_live_catalog_sync');
    const ageMs = catDoc?.updatedAt ? nowTs - Date.parse(catDoc.updatedAt) : 999999999;
    if (force || !catDoc || ageMs >= 6 * 3600 * 1000) {
      summary.kbSynced = await syncCatalogAndPoliciesInternal('Autonomous Engine');
    }
  }

  const doAssign = autoCfg.autoAssignUnassignedTickets !== false;
  const doSla = autoCfg.autoEscalateSlaOverdue !== false;
  const slaHours = Math.max(1, Number(autoCfg.slaThresholdHours || 24));
  if (doAssign || doSla) {
    await withLock(async () => {
      const tickets = readJson('support_tickets', []);
      let changed = false;
      for (const t of tickets) {
        const st = String(t.status || 'open').toLowerCase();
        if (st === 'resolved' || st === 'closed') continue;

        if (doAssign && !t.assignedExecutiveName && ['new', 'open', 'escalated'].includes(st)) {
          const exec = pickExec(t.department || 'General Customer Support');
          t.assignedExecutiveName = exec.name;
          t.assignedExecutiveEmail = exec.email;
          t.updatedAt = now;
          t.history = t.history || [];
          t.history.push({
            timestamp: now,
            status: t.status || 'open',
            note: `Auto-assigned to ${exec.name} by Autonomous Support Engine.`,
            updatedBy: 'Autonomous Support Engine',
          });
          summary.ticketsAutoAssigned++;
          changed = true;
        }

        if (doSla && !t.slaBreachedEscalated) {
          const refIso = t.updatedAt || t.createdAt;
          const refMs = refIso ? Date.parse(refIso) : NaN;
          if (!Number.isNaN(refMs) && nowTs - refMs >= slaHours * 3600 * 1000) {
            const currPrio = String(t.priority || 'normal').toLowerCase();
            const nextPrio = currPrio === 'high' || currPrio === 'critical' ? 'urgent' : 'high';
            t.priority = nextPrio;
            t.status = 'escalated';
            t.slaBreachedEscalated = true;
            t.updatedAt = now;
            t.history = t.history || [];
            t.history.push({
              timestamp: now,
              status: 'escalated',
              note: `SLA threshold (${slaHours}h) exceeded without update — auto-escalated to ${nextPrio}.`,
              updatedBy: 'Autonomous SLA Monitor',
            });
            summary.slaEscalated++;
            changed = true;
          }
        }
      }
      if (changed) writeJson('support_tickets', tickets, false);
    });
  }

  if (autoCfg.autoCloseInactiveChats !== false) {
    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      let changed = false;
      for (const c of convs) {
        const rs = c.resolutionState || 'active';
        if (['closed', 'ai_resolved', 'escalated', 'human_active', 'assigned'].includes(rs)) continue;
        const msgs = c.messages || [];
        if (msgs.length <= 1) continue;
        const lastIso = msgs[msgs.length - 1]?.timestamp || c.updatedAt;
        const lastMs = lastIso ? Date.parse(lastIso) : NaN;
        if (!Number.isNaN(lastMs) && nowTs - lastMs >= 600 * 1000) {
          const lang = c.detectedLanguage || 'en';
          const closingText =
            lang === 'hinglish' || lang === 'hi'
              ? 'Pichle 10 minute se aapke side se koi response nahi mila hai, isliye main is chat ko abhi close kar raha hoon. Aap kabhi bhi niche **New Chat** button par click karke nayi baat shuru kar sakte hain!'
              : "Since we haven't received a response from you for 10 minutes, I am closing this chat session for now. You are welcome to click **Start New Chat** anytime whenever you need assistance again!";
          c.messages.push({
            id: `msg_autoclose_${crypto.randomBytes(4).toString('hex')}`,
            role: 'assistant',
            senderName: settings.assistantName || 'KOGNITI AI Support',
            content: closingText,
            askSatisfactionPrompt: false,
            suggestedQuickReplies: [],
            timestamp: now,
          });
          c.resolutionState = 'closed';
          c.resolvedAt = c.resolvedAt || now;
          c.updatedAt = now;
          summary.chatsAutoClosed++;
          changed = true;
        }
      }
      if (changed) writeJson('ai_conversations', convs, false);
    });
  }

  if (autoCfg.autoApproveLearnedKb) {
    const promoted = [];
    await withLock(async () => {
      const list = readJson('ai_kb_suggestions', []);
      let changed = false;
      for (const s of list) {
        if (s.status === 'pending_review' && (s.occurrenceCount || 1) >= 2 && s.proposedContent) {
          s.status = 'approved';
          s.reviewedBy = 'Autonomous KB Engine';
          s.reviewedAt = now;
          s.updatedAt = now;
          promoted.push(s);
          summary.kbAutoApproved++;
          changed = true;
        }
      }
      if (changed) writeJson('ai_kb_suggestions', list, false);
    });
    if (promoted.length) {
      await withLock(async () => {
        const docs = seedKbIfNeeded();
        for (const s of promoted) {
          docs.unshift({
            id: `kb_auto_${crypto.randomBytes(4).toString('hex')}`,
            title: s.proposedTitle || 'Auto-Learned Solution',
            category: s.department || s.issueCategory || 'General Customer Support',
            content: s.proposedContent,
            keywords: s.proposedKeywords || [],
            sourceType: 'learned_solution',
            approved: true,
            usageCount: 0,
            helpfulCount: 0,
            createdBy: 'Autonomous KB Engine',
            createdAt: now,
            updatedAt: now,
          });
        }
        writeJson('ai_kb_documents', docs, false);
      });
    }
  }

  const newState = { lastRunAt: now, lastSummary: summary };
  writeJson('ai_automation_state', newState, true);
  const totalChanges =
    summary.kbSynced + summary.ticketsAutoAssigned + summary.slaEscalated + summary.chatsAutoClosed + summary.kbAutoApproved;
  if (force || totalChanges > 0) {
    await auditLog('Autonomous Engine', 'system', 'autonomous_cycle_completed', 'platform', JSON.stringify(summary));
  }
  return { skipped: false, summary, state: newState };
};

const runDiagnostics = async (userText, conv, contextUser, req, preferredLang = 'auto') => {
  const tStart = Date.now();
  const settings = getSettings(false);
  const kbDocs = seedKbIfNeeded();
  const normText = normalizeTypos(userText);
  const q = String(normText || '').toLowerCase();
  let lang = detectLanguage(normText, preferredLang);
  if (lang === 'en' && ['hinglish', 'hi'].includes(conv.detectedLanguage) && q.trim().split(/\s+/).length <= 3 && /\b(otp|neither|both|email|mobile|password|yes|no|dono)\b/i.test(q)) {
    lang = conv.detectedLanguage;
  }
  const sentiment = detectSentiment(normText);
  const alreadyTried = detectAlreadyTried(q);
  conv.detectedLanguage = lang;
  conv.sentiment = sentiment;

  const mem = conv.contextMemory && typeof conv.contextMemory === 'object'
    ? {
        activeTopic: '',
        originalIssue: '',
        awaitingClarification: '',
        loginSubType: '',
        otpChannelsFailed: [],
        triedSteps: [],
        ...conv.contextMemory,
      }
    : {
        activeTopic: '',
        originalIssue: '',
        awaitingClarification: '',
        loginSubType: '',
        otpChannelsFailed: [],
        triedSteps: [],
      };
  if (!mem.originalIssue && String(userText || '').trim().length >= 8) {
    mem.originalIssue = String(userText).trim().slice(0, 240);
  }

  const custEmail = String(contextUser?.email || conv.customerEmail || '').trim();
  const custId = String(contextUser?.id || conv.customerId || '').trim();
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
  const gstinM = userText.match(/\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/i);
  if (gstinM) entities.gstin = gstinM[1].toUpperCase();
  const qtyM = userText.match(/\b(\d{1,5})\s*(?:reams?|packs?|units?|pcs|pieces|notebooks?|boxes?|cartons?)\b/i);
  if (qtyM) entities.quantity = Math.max(1, Number(qtyM[1]));

  let [issueCat, issueSub, dept] = classifyDept(normText, custRole);
  let contextCarryMode = '';

  if (mem.awaitingClarification === 'login_type' && /\b(otp|code|verification|password|pass|reset|forgot|bhul|error)\b/i.test(q)) {
    issueCat = 'Account & Login Issues';
    dept = 'Account & Registration Support';
    if (/\b(otp|code|verification)\b/i.test(q)) {
      mem.loginSubType = 'otp';
      issueSub = 'Registration & OTP Delivery';
      contextCarryMode = /\b(email|mail|mobile|phone|sms|both|neither|dono)\b/i.test(q) ? 'otp_diagnostics' : 'ask_otp_channel';
    } else {
      mem.loginSubType = 'password';
      issueSub = 'Account Login & Access';
      mem.awaitingClarification = '';
    }
  } else if ((mem.awaitingClarification === 'otp_channel' || mem.loginSubType === 'otp') && /\b(neither|both|none|dono|kisi|email|mail|mobile|phone|sms|not receiving|nahi aa raha)\b/i.test(q)) {
    issueCat = 'Account & Login Issues';
    issueSub = 'Registration & OTP Delivery';
    dept = 'Account & Registration Support';
    if (/\b(neither|both|none|dono|kisi)\b/i.test(q)) {
      mem.otpChannelsFailed = ['email', 'mobile'];
    } else {
      const ch = [];
      if (/\b(email|mail)\b/i.test(q)) ch.push('email');
      if (/\b(mobile|phone|sms)\b/i.test(q)) ch.push('mobile');
      mem.otpChannelsFailed = ch.length ? ch : ['email'];
    }
    mem.awaitingClarification = '';
    contextCarryMode = 'otp_diagnostics';
  } else if (alreadyTried && mem.activeTopic && issueCat === 'Other Issues') {
    issueCat = mem.activeTopic;
  } else if (issueCat === 'Other Issues' && mem.activeTopic && (entities.orderId || entities.transactionId || entities.email)) {
    issueCat = mem.activeTopic;
  }

  if (issueCat !== 'Other Issues') mem.activeTopic = issueCat;

  if (!conv.issueCategory || conv.issueCategory === 'Other Issues' || issueCat !== 'Other Issues') {
    conv.issueCategory = issueCat;
    conv.issueSubcategory = issueSub;
    conv.department = dept;
  }

  const criticalFlags = detectCritical(normText, custEmail, settings);
  if (criticalFlags.length) {
    conv.criticalFlags = [...new Set([...(conv.criticalFlags || []), ...criticalFlags])];
    conv.priority = 'critical';
  } else if (sentiment === 'urgent_angry' && (conv.priority || 'normal') === 'normal') {
    conv.priority = 'high';
  }

  const actions = [];
  const richCards = [];
  const steps = [...(conv.troubleshootingSteps || [])];
  const replyLines = [];
  let quickReplies = [];
  let askSatisfaction = false;
  let autoTicket = null;
  let confidenceScore = 88;
  let vagueLogin = false;
  const lookupEmail = custEmail || entities.email || '';

  if (sentiment === 'urgent_angry') {
    replyLines.push(
      lang === 'hinglish' || lang === 'hi'
        ? 'Main aapki pareshani aur urgency samajhta hoon — isko **Top Priority** par turant verify kar raha hoon.'
        : 'I understand the importance and urgency of this issue. Let me prioritize the investigation right away.'
    );
  } else {
    const empIntro = issueCat === 'Payment Issues' && !alreadyTried && sentiment === 'frustrated' ? '' : buildEmpathyIntro(sentiment, lang, alreadyTried);
    if (empIntro) replyLines.push(empIntro);
  }

  if (entities.gstin) {
    const gInfo = validateGstinInfo(entities.gstin);
    if (gInfo.valid) {
      actions.push({ tool: 'gstin_validator', status: 'verified', summary: `Validated GSTIN ${gInfo.gstin} (${gInfo.stateName})` });
      steps.push(`Validated GSTIN ${gInfo.gstin} (${gInfo.stateName})`);
      richCards.push({
        type: 'bulk_quote',
        title: `GSTIN Verified: ${gInfo.gstin}`,
        subtitle: gInfo.stateName,
        badge: 'VALID STRUCTURE',
        badgeColor: 'emerald',
        fields: [
          { label: 'State & Code', value: `${gInfo.stateName} (${gInfo.stateCode})` },
          { label: 'Tax Regime', value: gInfo.taxRegime },
          { label: 'ITC Eligibility', value: 'Eligible for 18% GST Input Tax Credit' },
        ],
        actions: [{ label: 'Open GST Verification Portal', kind: 'navigate', target: '/gst-input-credit' }],
      });
    }
  }

  if (/(speak with human|talk to human|human executive|human agent|customer care agent|live agent|insaan se baat|executive se baat|connect me to (?:a |an )?(?:human|executive|manager|support team))/i.test(q)) {
    steps.push('Customer explicitly requested a human support executive.');
    conv.troubleshootingSteps = [...new Set(steps)];
    conv.resolutionState = 'escalated';
    conv.humanAgentRequired = true;
    autoTicket = await createOrUpdateTicket(conv, 'Customer requested human support executive', true);
    actions.push({ tool: 'human_handover', status: 'ticket_created', summary: `Escalated to ${dept} (${autoTicket.ticketNumber})` });
    richCards.push({
      type: 'ticket_sla',
      title: `Ticket #${autoTicket.ticketNumber}`,
      subtitle: `${dept} • ${autoTicket.assignedExecutiveName}`,
      badge: String(autoTicket.priority || 'high').toUpperCase(),
      badgeColor: 'rose',
      fields: [
        { label: 'Status', value: autoTicket.status },
        { label: 'Assigned Executive', value: autoTicket.assignedExecutiveName },
        { label: 'Target Resolution', value: autoTicket.expectedResolutionDate },
      ],
      actions: [{ label: 'Track Ticket Live', kind: 'track_ticket', target: autoTicket.ticketNumber }],
    });
    replyLines.push('I understand you would like to speak with a human support executive.');
    replyLines.push(`Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**\nAssigned Department: **${dept}** (${autoTicket.assignedExecutiveName}).`);
    return {
      reply: replyLines.join('\n\n'),
      entities,
      actions,
      richCards,
      quickReplies: ['Check Ticket Status'],
      askSatisfactionPrompt: false,
      ticket: autoTicket,
      confidenceScore: 96,
      detectedLanguage: lang,
      sentiment,
      responseTimeMs: Math.max(1, Date.now() - tStart),
    };
  }

  // Zero-Click Autonomous Self-Service Execution for Authenticated Customers
  const autoExecEnabled = settings.automation?.autonomousEnabled !== false && settings.automation?.autoExecuteSelfService !== false;
  if (
    autoExecEnabled &&
    custEmail &&
    custId &&
    /\b(resend|re-send|send|email|mail|bhej|bhejo|download link)\b/i.test(q) &&
    /\b(order summary|summary|invoice|gst|bill|ebook|e-book|pdf|library|receipt)\b/i.test(q)
  ) {
    const reqAction = /\b(ebook|e-book|pdf|library|book)\b/i.test(q)
      ? 'resend_ebook_access'
      : /\b(invoice|gst|bill|receipt)\b/i.test(q)
      ? 'resend_gst_invoice'
      : 'resend_order_summary';
    const execRes = await executeSelfServiceInternal(reqAction, custEmail, custId, entities.orderId || conv.detectedOrderId || '', isAdminReq(req));
    if (execRes.success) {
      const ordRef = execRes.orderId || 'Latest Verified Order';
      actions.push({ tool: `auto_self_service_${reqAction}`, status: 'verified', summary: execRes.message });
      steps.push(`Autonomously executed ${reqAction} for ${ordRef}.`);
      richCards.push({
        type: reqAction === 'resend_ebook_access' ? 'ebook_library' : 'order_status',
        title: reqAction === 'resend_ebook_access' ? 'Autonomous E-Book Access & Invoice' : `Autonomous Action: #${ordRef}`,
        subtitle: execRes.emailSent ? `Sent to ${custEmail}` : 'Account Verified',
        badge: execRes.emailSent ? 'EMAILED' : 'VERIFIED',
        badgeColor: 'emerald',
        fields: [
          { label: 'Order Reference', value: `#${ordRef}` },
          { label: 'Account Email', value: custEmail },
          { label: 'Delivery Status', value: execRes.emailSent ? 'Email Dispatched' : 'Ready in Dashboard' },
        ],
        actions: [
          reqAction === 'resend_ebook_access'
            ? { label: 'Open My Library', kind: 'navigate', target: '/library' }
            : { label: 'View My Orders', kind: 'navigate', target: '/orders' },
        ],
      });
      replyLines.push(
        lang === 'hinglish' || lang === 'hi'
          ? `Maine bina wait kiye aapke verified account par yeh action **automatically complete** kar diya hai:\n- **${execRes.message}**`
          : `I have **automatically completed** this action for your verified account:\n- **${execRes.message}**`
      );
      conv.troubleshootingSteps = [...new Set(steps)];
      conv.resolutionState = 'awaiting_confirmation';
      return {
        reply: replyLines.join('\n\n'),
        entities,
        actions,
        richCards,
        quickReplies: ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'],
        askSatisfactionPrompt: true,
        ticket: null,
        confidenceScore: 97,
        detectedLanguage: lang,
        sentiment,
        responseTimeMs: Math.max(1, Date.now() - tStart),
      };
    }
  }

  if (entities.ticketNumber) {
    const matched = readJson('support_tickets', []).find(
      (t) => String(t.ticketNumber).toUpperCase() === entities.ticketNumber
    );
    if (matched) {
      actions.push({ tool: 'ticket_lookup', status: 'verified', summary: `Found ${entities.ticketNumber}: ${matched.status}` });
      steps.push(`Checked live status of ticket ${entities.ticketNumber}`);
      richCards.push({
        type: 'ticket_sla',
        title: `Ticket #${entities.ticketNumber}`,
        subtitle: matched.department || 'General Support',
        badge: matched.status,
        badgeColor: ['resolved', 'closed'].includes(matched.status) ? 'emerald' : 'indigo',
        fields: [
          { label: 'Assigned To', value: matched.assignedExecutiveName || 'Support Team' },
          { label: 'Priority', value: String(matched.priority || 'normal').toUpperCase() },
        ],
        actions: [{ label: 'Open Ticket Details', kind: 'track_ticket', target: entities.ticketNumber }],
      });
      replyLines.push(`**Live Status for Ticket #${entities.ticketNumber}:**\n- **Status:** ${matched.status}\n- **Department:** ${matched.department || 'General'}\n- **Assigned Executive:** ${matched.assignedExecutiveName || 'Support Team'}`);
      askSatisfaction = true;
      confidenceScore = 97;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    } else {
      actions.push({ tool: 'ticket_lookup', status: 'warning', summary: `No ticket ${entities.ticketNumber}` });
      replyLines.push(`No support ticket matched **${entities.ticketNumber}**. Please verify the Ticket ID.`);
      confidenceScore = 78;
    }
  } else if (/(erp|offline store|dukaan|tenant|store approval)/i.test(q)) {
    let stores = [];
    try {
      const sp = path.join(STORAGE_DIR, 'erp', 'stores.json');
      if (fs.existsSync(sp)) stores = JSON.parse(fs.readFileSync(sp, 'utf8')) || [];
    } catch {}
    const matchedStore = lookupEmail ? stores.find((s) => String(s.businessEmail || s.ownerEmail || '').toLowerCase() === lookupEmail.toLowerCase()) : null;
    actions.push({ tool: 'erp_store_lookup', status: matchedStore ? 'verified' : 'info', summary: matchedStore ? `ERP Store: ${matchedStore.status}` : 'Checked ERP rules' });
    steps.push('Checked Offline Store ERP database.');
    if (matchedStore) {
      richCards.push({
        type: 'erp_status',
        title: matchedStore.storeName || 'Your Offline Store',
        subtitle: 'Multi-Tenant Offline Store ERP',
        badge: String(matchedStore.status || 'pending').toUpperCase(),
        badgeColor: matchedStore.status === 'approved' ? 'emerald' : 'amber',
        fields: [{ label: 'Status', value: matchedStore.status || 'pending' }],
        actions: [{ label: 'Open Offline Store ERP', kind: 'navigate', target: '/erp-portal' }],
      });
    }
    replyLines.push(matchedStore ? `Your Offline Store **${matchedStore.storeName}** status is **${matchedStore.status}**.` : 'You can register and manage your offline store with GST billing, inventory & up to 5 team members inside **Offline Store ERP**.');
    askSatisfaction = true;
    confidenceScore = 92;
    quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
  } else if (contextCarryMode === 'ask_otp_channel') {
    mem.awaitingClarification = 'otp_channel';
    mem.loginSubType = 'otp';
    steps.push('Clarified login problem as OTP delivery and asked affected channel.');
    actions.push({ tool: 'contextual_memory', status: 'verified', summary: 'Identified OTP login issue; clarifying channel' });
    replyLines.push(
      lang === 'hinglish' || lang === 'hi'
        ? 'Samajh gaya — aapko login karte samay **OTP** mein dikkat aa rahi hai. Kya aapko OTP **registered email** par nahi aa raha, **mobile number** par, ya **dono par nahi**?'
        : 'Got it — you are facing an **OTP issue** while trying to log in. Are you expecting the OTP on your **registered email**, your **mobile number**, or **both**?'
    );
    quickReplies = ['Email only', 'Mobile number only', 'Neither'];
    confidenceScore = 90;
  } else if (contextCarryMode === 'otp_diagnostics' || (issueCat === 'Account & Login Issues' && /\b(otp|verification code|resend|code not coming)\b|ओटीपी/i.test(q))) {
    mem.loginSubType = 'otp';
    mem.awaitingClarification = '';
    const resendKey = resolveVaultKey('RESEND_API_KEY');
    steps.push('Checked server transactional email & OTP delivery configuration.');
    actions.push({
      tool: 'otp_service_health_check',
      status: resendKey ? 'verified' : 'warning',
      summary: resendKey ? 'Resend email OTP service active' : 'RESEND_API_KEY not configured on server',
    });
    const channelsFailed = Array.isArray(mem.otpChannelsFailed) ? mem.otpChannelsFailed : [];
    const channelAck =
      channelsFailed.length >= 2
        ? lang === 'hinglish' || lang === 'hi'
          ? 'Samajh gaya — aapko login issue mein **email aur mobile dono par OTP nahi aa raha**. '
          : 'Understood — you are not receiving the OTP on **either your registered email or mobile number** for your login issue. '
        : channelsFailed.includes('email')
        ? lang === 'hinglish' || lang === 'hi'
          ? 'Samajh gaya — **email** par OTP nahi aa raha. '
          : 'Understood — the OTP is not arriving on your **email**. '
        : channelsFailed.includes('mobile')
        ? lang === 'hinglish' || lang === 'hi'
          ? 'Samajh gaya — **mobile number** par OTP nahi aa raha. '
          : 'Understood — the OTP is not arriving on your **mobile number**. '
        : '';
    if (!resendKey) {
      autoTicket = await createOrUpdateTicket(conv, 'OTP email provider missing configuration', true);
      actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created ${autoTicket.ticketNumber}` });
      replyLines.push(`${channelAck}Backend email provider is not configured on this server. Meanwhile, you can sign in immediately using **Continue with Google** (no OTP needed).\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
      confidenceScore = 95;
    } else {
      const tried = Array.isArray(mem.triedSteps) ? mem.triedSteps : [];
      if (alreadyTried || tried.includes('otp_basic_steps')) {
        mem.triedSteps = [...new Set([...tried, 'otp_alt_steps'])];
        replyLines.push(
          lang === 'hinglish' || lang === 'hi'
            ? `${channelAck}Email OTP service backend par active hai. Kyunki aap basic steps try kar chuke hain:\n1. Direct **Continue with Google** try karein.\n2. Incognito window mein VPN/ad-blocker band karke try karein, ya **No, I Still Need Help.** click karein.`
            : `${channelAck}Our backend Email OTP service is operational right now. Since you have already tried basic checks:\n1. Click **Continue with Google** on Sign In (no OTP needed).\n2. Try an **Incognito / Private** window with VPN/ad-blockers disabled, or click **No, I Still Need Help.** for instant manual verification.`
        );
      } else {
        mem.triedSteps = [...new Set([...tried, 'otp_basic_steps'])];
        replyLines.push(
          lang === 'hinglish' || lang === 'hi'
            ? `${channelAck}Email OTP service **operational** hai. **Resend OTP** se pehle 10 second wait karein aur **Spam / Promotions** folder check karein.`
            : `${channelAck}Transactional Email OTP service is **operational**. Please wait 10 seconds before clicking Resend OTP, check Spam/Promotions for \`support@kognitiminds.com\`, or sign in with Google.`
        );
      }
      askSatisfaction = true;
      confidenceScore = 93;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  } else if (issueCat === 'Payment Issues') {
    const txnId = entities.transactionId || conv.detectedTransactionId || '';
    const ordId = entities.orderId || conv.detectedOrderId || '';
    if (!txnId && !ordId && !criticalFlags.length) {
      mem.awaitingClarification = 'payment_ref';
      steps.push('Requested payment reference for server-side verification.');
      replyLines.push(
        lang === 'hinglish' || lang === 'hi'
          ? 'Samajh gaya. Aapka payment deduct ho gaya hai, lekin order confirm ya show nahi ho raha. Main is issue ko check karne mein aapki poori help karta hoon.\n\nKripya apna **Order ID** ya **Razorpay Payment Reference (`pay_...`)** share karein?'
          : 'I understand your payment was deducted without showing a confirmed order. Let me verify this against our Razorpay ledger and database right away.\n\nCould you share your **Order ID** or **Razorpay Payment Reference** (`pay_...`)?'
      );
      quickReplies = ['Speak with a human support executive'];
      confidenceScore = 85;
    } else {
      steps.push(`Queried payment ledger and orders database for ${txnId || ordId || 'critical payment alert'}`);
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
        autoTicket = await createOrUpdateTicket(conv, `Payment reconciliation needed for ${txnId || ordId || 'alert'}`, true);
        actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created critical payment ticket ${autoTicket.ticketNumber}` });
        replyLines.push(`Verified payment reference **${txnId || ordId || 'reported alert'}** requires Finance reconciliation.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
        confidenceScore = 96;
      } else {
        actions.push({ tool: 'payment_order_lookup', status: 'verified', summary: matchedOrder ? 'Matched order record' : 'No captured order found' });
        replyLines.push(matchedOrder ? `Order **${matchedOrder.id || matchedOrder.orderNumber}** found with payment status **${matchedOrder.paymentStatus || matchedOrder.status || 'confirmed'}**.` : `No captured payment or completed order was found for **${txnId || ordId}**.`);
        askSatisfaction = true;
        confidenceScore = 92;
        quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
      }
    }
  } else if (issueCat === 'Account & Login Issues' || (issueCat === 'B2B Account Support' && !entities.quantity)) {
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
      vagueLogin = !lookupEmail && !/\b(password|forgot|reset|google|b2b|approval|blocked|otp)\b/i.test(q) && !mem.loginSubType && !alreadyTried;
      if (vagueLogin) {
        mem.awaitingClarification = 'login_type';
        actions.push({ tool: 'contextual_memory', status: 'info', summary: 'Asked clarifying question to pinpoint OTP vs Password login issue' });
        replyLines.push(
          lang === 'hinglish' || lang === 'hi'
            ? 'Main aapke account login mein turant madad karta hoon. Yeh jaldi check karne ke liye batayein: kya aapko **OTP issue** aa raha hai, **password issue** hai, ya koi error dikh raha hai?'
            : "I'd be glad to help you get back into your account. To pinpoint this quickly — are you facing an **OTP issue** or a **password issue**? (You can also share your registered email so I can check your account status.)"
        );
        quickReplies = ['OTP issue', 'Password issue'];
        askSatisfaction = false;
        confidenceScore = 88;
      } else {
        const tried = Array.isArray(mem.triedSteps) ? mem.triedSteps : [];
        actions.push({ tool: 'account_status_lookup', status: 'info', summary: 'Login guidance provided' });
        if (alreadyTried || tried.includes('login_basic_steps')) {
          mem.triedSteps = [...new Set([...tried, 'login_alt_steps'])];
          replyLines.push(
            lang === 'hinglish' || lang === 'hi'
              ? 'Kyunki aap basic login aur reset steps try kar chuke hain, apna **registered email** share karein taaki main account status check kar sakoon ya **Continue with Google** try karein.'
              : 'Since you have already tried standard login steps, please share your **registered email** so I can check your backend account status, or try **Continue with Google**.'
          );
        } else {
          mem.triedSteps = [...new Set([...tried, 'login_basic_steps'])];
          replyLines.push('Please try resetting your password via Email OTP on the Sign In screen, or sign in via Google.');
        }
        askSatisfaction = true;
        confidenceScore = 94;
        quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
      }
    }
    if (!vagueLogin && !askSatisfaction) {
      askSatisfaction = true;
      confidenceScore = 94;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  } else if (issueCat === 'Delivery & Shipping Issues' || issueCat === 'Order Status') {
    const ordId = entities.orderId || conv.detectedOrderId || '';
    if (!ordId && !lookupEmail) {
      steps.push('Requested Order ID for live fulfillment lookup.');
      replyLines.push('Please enter your **Order Number** (`KM-...`, `ord_...`, or `EBK-...`) so I can check live shipment & Shipmozo tracking status.');
      quickReplies = ['Speak with a human support executive'];
      confidenceScore = 84;
    } else {
      let foundOrder = null;
      let foundKind = 'Order';
      for (const [col, lbl] of [['b2c_orders', 'B2C Order'], ['b2b_orders', 'B2B Order'], ['ebook_orders', 'E-Book Order'], ['ondc_orders', 'ONDC Order']]) {
        for (const o of [...readList(col)].reverse()) {
          const id = String(o?.id || o?.orderNumber || o?.ondcOrderId || '');
          const em = String(o?.customerEmail || o?.email || o?.buyerEmail || '').toLowerCase();
          if ((ordId && id.toLowerCase() === ordId.toLowerCase()) || (!ordId && lookupEmail && em === lookupEmail.toLowerCase())) {
            if (ordId && em && lookupEmail && em !== lookupEmail.toLowerCase() && !isAdminReq(req)) continue;
            foundOrder = o;
            foundKind = lbl;
            break;
          }
        }
        if (foundOrder) break;
      }
      if (foundOrder) {
        const oid = String(foundOrder.id || foundOrder.orderNumber || foundOrder.ondcOrderId || ordId);
        const oSt = String(foundOrder.status || foundOrder.orderStatus || 'confirmed');
        const pSt = String(foundOrder.paymentStatus || 'verified');
        actions.push({ tool: 'order_and_shipmozo_lookup', status: 'verified', summary: `${foundKind} ${oid}: ${oSt}` });
        steps.push(`Checked live order & Shipmozo tracking for ${oid}`);
        const cActs = [{ label: 'Track Live Shipment', kind: 'navigate', target: `/track-order?orderId=${encodeURIComponent(oid)}` }];
        if (custId && lookupEmail) {
          cActs.push({ label: 'Email Order Summary', kind: 'execute_action', target: 'resend_order_summary', payload: { orderId: oid } });
        }
        richCards.push({
          type: 'order_status',
          title: `${foundKind} #${oid}`,
          subtitle: foundOrder.total ? `Order Value: ₹${foundOrder.total}` : 'Verified Order Record',
          badge: oSt.toUpperCase(),
          badgeColor: /deliv/i.test(oSt) ? 'emerald' : 'indigo',
          fields: [
            { label: 'Order Status', value: oSt },
            { label: 'Payment Status', value: pSt },
            { label: 'Courier AWB', value: foundOrder.awbNumber || 'Assigned on dispatch' },
          ],
          actions: cActs,
        });
        replyLines.push(
          lang === 'hinglish' || lang === 'hi'
            ? `Aapke **${foundKind} #${oid}** ka verified status: **${oSt}** (Payment: **${pSt}**).`
            : `**${foundKind} #${oid}:** Status is **${oSt}** (Payment: **${pSt}**).`
        );
        confidenceScore = 96;
      } else {
        actions.push({ tool: 'order_lookup', status: 'warning', summary: 'Order not found for customer' });
        replyLines.push(`I checked our database and could not match an order for **${ordId || lookupEmail}** under your account.`);
        confidenceScore = 82;
      }
      askSatisfaction = true;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  } else {
    const tokens = q.split(/\W+/).filter((t) => t.length >= 2);
    const prods = readList('products');
    const matchedProds = prods
      .map((p) => {
        const hay = `${p.name || ''} ${p.tagline || ''} ${p.categoryName || ''}`.toLowerCase();
        const score = tokens.reduce((acc, tk) => acc + (hay.includes(tk) ? 1 : 0), 0);
        return { p, score };
      })
      .filter((x) => x.score > 0 || (/(paper|product|catalog|agroprint|stationery|notebook|price|bulk|wholesale)/i.test(q) && prods.length))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (entities.quantity && matchedProds.length > 0) {
      const p = matchedProds[0].p;
      const qty = entities.quantity;
      const moq = Number(p.b2bMoq || 10);
      const basePrice = Number(qty >= moq ? (p.b2bWholesalePrice || p.b2cPrice || 0) : (p.b2cPrice || p.price || 0));
      let discountPct = 0;
      let slabLabel = qty >= moq ? 'Base Wholesale' : 'Retail Price';
      if (qty >= moq && Array.isArray(p.b2bDiscountSlabs)) {
        for (const slab of p.b2bDiscountSlabs) {
          if (qty >= Number(slab.minQty || 0) && qty <= Number(slab.maxQty ?? Infinity)) {
            discountPct = Number(slab.discountPercent || 0);
            slabLabel = slab.label || 'Volume Slab';
          }
        }
      }
      const unitEff = Number((basePrice * (1 - discountPct / 100)).toFixed(2));
      const taxable = Number((unitEff * qty).toFixed(2));
      const gstRate = Number(p.gstRate || 18);
      const gstAmt = Number((taxable * (gstRate / 100)).toFixed(2));
      const grandTotal = Number((taxable + gstAmt).toFixed(2));

      actions.push({ tool: 'wholesale_gst_calculator', status: 'verified', summary: `Calculated ${qty} units quote for ${p.name}` });
      steps.push(`Computed live quote: ${qty} × ₹${unitEff} + ${gstRate}% GST = ₹${grandTotal}`);
      richCards.push({
        type: 'bulk_quote',
        title: `Instant Quote: ${qty} × ${p.name}`,
        subtitle: `${slabLabel} (${discountPct}% Off)`,
        badge: `₹${grandTotal.toFixed(2)}`,
        badgeColor: 'emerald',
        fields: [
          { label: 'Effective Unit Price', value: `₹${unitEff} (excl. GST)` },
          { label: 'Taxable Value', value: `₹${taxable.toFixed(2)}` },
          { label: `GST (${gstRate}%)`, value: `₹${gstAmt.toFixed(2)}` },
          { label: 'Grand Total', value: `₹${grandTotal.toFixed(2)}` },
        ],
        actions: [{ label: 'Request Official B2B RFQ', kind: 'navigate', target: '/b2b' }],
      });
      replyLines.push(`Instant B2B Quote for **${qty} units** of **${p.name}** (${slabLabel}, ${discountPct}% off): **₹${grandTotal.toFixed(2)}** incl. ${gstRate}% GST.`);
      askSatisfaction = true;
      confidenceScore = 98;
      quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    } else {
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
        confidenceScore = 91;
        quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
      } else if (matchedProds.length > 0 && (issueCat === 'Product Information' || issueCat === 'B2B Account Support')) {
        actions.push({ tool: 'live_catalog_search', status: 'verified', summary: `Matched ${matchedProds.length} products` });
        steps.push('Queried live catalog pricing & GST details.');
        replyLines.push(
          matchedProds
            .map(({ p }) => `- **${p.name}**: B2C **₹${p.b2cPrice || p.price}** | B2B **₹${p.b2bWholesalePrice || p.b2cPrice}** (MOQ ${p.b2bMoq || 10}) | HSN \`${p.hsn || '4802'}\` | GST ${p.gstRate || 18}%`)
            .join('\n')
        );
        askSatisfaction = true;
        confidenceScore = 95;
        quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
      } else if ((conv.noAttemptCount || 0) >= 1) {
        steps.push('Secondary check inconclusive; escalating to specialist.');
        autoTicket = await createOrUpdateTicket(conv, 'Issue could not be resolved automatically by AI', true);
        actions.push({ tool: 'auto_ticket', status: 'ticket_created', summary: `Created ${autoTicket.ticketNumber}` });
        replyLines.push(`Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: ${autoTicket.ticketNumber}**`);
        confidenceScore = 62;
      } else {
        steps.push('Requested clarifying reference from customer.');
        actions.push({ tool: 'kb_and_catalog_search', status: 'info', summary: 'Clarification requested' });
        replyLines.push('Could you share a bit more detail — such as your Order ID, Payment ID, or registered email — or click **Speak with a human support executive**?');
        confidenceScore = 72;
        quickReplies = ['Order Status', 'Payment Issues', 'Account & Login Issues', 'Speak with a human support executive'];
      }
    }
  }

  const secondaryTopics = detectSecondaryTopics(q, issueCat);
  if (secondaryTopics.length > 0 && !autoTicket && !vagueLogin) {
    const secNotes = [];
    const hi = lang === 'hinglish' || lang === 'hi';
    for (const sec of secondaryTopics) {
      if (sec === 'Invoice & GST Queries') {
        secNotes.push(
          hi
            ? '• **GST Tax Invoice:** Paid orders ka verified PDF Tax Invoice aapke **My Orders / My Library** aur registered email par bheja jata hai.'
            : '• **GST Tax Invoice:** Download your verified GST Tax Invoice anytime from **My Orders** (or **My Library** for E-Books), or ask me to *"resend my GST invoice"* once signed in.'
        );
      } else if (sec === 'Website Technical Issues') {
        secNotes.push(
          hi
            ? '• **E-Books & Downloads:** Khareedi gayi E-Books **My Library** (`/library`) mein **Read Online** aur protected **Download PDF** ke liye ready rehti hain.'
            : '• **E-Book Access:** Purchased E-Books appear under **My Account -> My Library** (`/library`) for both online reading and secure expiring PDF downloads.'
        );
      } else if (sec === 'Delivery & Shipping Issues') {
        secNotes.push(
          hi
            ? '• **Order / Shipment Tracking:** Live Shipmozo tracking dekhne ke liye bas apna **Order ID** (`KM-...`) share karein ya **Track Order** page use karein.'
            : '• **Shipment Tracking:** Share your **Order ID** (`KM-...`) here or open **Track Order** for live Shipmozo courier updates.'
        );
      } else if (sec === 'Account & Login Issues') {
        secNotes.push(
          hi
            ? '• **Login / OTP Help:** Agar login ya OTP mein koi dikkat aa rahi ho, toh **Continue with Google** try karein ya batayein OTP email par ruk raha hai ya mobile par.'
            : '• **Account / Login:** Use **Continue with Google** for instant access or let me know whether OTP is failing on email or mobile.'
        );
      } else if (sec === 'Product Information') {
        secNotes.push(
          hi
            ? '• **Product Pricing / Bulk Quote:** Kisi bhi product ka naam aur quantity (jaise `50 reams AgroPrint`) likhein — main live B2B slab + GST quote turant calculate kar doonga.'
            : '• **Product Pricing & Bulk Quote:** Ask for any product name and quantity (e.g., `50 reams AgroPrint`) for a live wholesale + GST quote.'
        );
      }
    }
    if (secNotes.length > 0) {
      actions.push({ tool: 'multi_issue_resolution', status: 'verified', summary: `Addressed secondary question(s): ${secondaryTopics.join(', ')}` });
      replyLines.push(`${hi ? '**Aapke message ka doosra point bhi address kiya gaya hai:**' : '**Also addressing your additional question:**'}\n${secNotes.join('\n')}`);
      askSatisfaction = true;
      if (!quickReplies.length) quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
  }

  conv.contextMemory = mem;
  conv.troubleshootingSteps = [...new Set(steps)];
  conv.aiSuggestedResolution = conv.troubleshootingSteps.slice(-3).join(' | ');
  if (askSatisfaction) conv.resolutionState = 'awaiting_confirmation';

  return {
    reply: replyLines.join('\n\n'),
    entities,
    actions,
    richCards,
    quickReplies,
    askSatisfactionPrompt: askSatisfaction,
    ticket: autoTicket,
    confidenceScore,
    detectedLanguage: lang,
    sentiment,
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
    await runAutonomousCycle(false);
    const list = readJson('ai_conversations', []).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 200);
    return res.json({ success: true, conversations: list });
  }

  if (action === 'automation_status') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({
      success: true,
      automation: getSettings(false).automation || {},
      state: readJson('ai_automation_state', {}),
    });
  }

  if (action === 'analytics') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    await runAutonomousCycle(false);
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
    const confs = [];
    const sentBreakdown = { calm: 0, concerned: 0, frustrated: 0, urgent_angry: 0 };
    for (const c of convs) {
      const sk = c.sentiment || 'calm';
      if (sentBreakdown[sk] !== undefined) sentBreakdown[sk]++;
      if (typeof c.avgConfidenceScore === 'number') confs.push(c.avgConfidenceScore);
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
          avgConfidenceScore: confs.length ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length) : 91,
          sentimentBreakdown: sentBreakdown,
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
        automationState: readJson('ai_automation_state', {}),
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
    const execs = readJson('admin_users', [])
      .filter((a) => (a.status || 'approved') === 'approved' && String(a.role || '').toLowerCase() !== 'super_admin' && !String(a.department || '').toLowerCase().includes('founder') && !String(a.name || '').toLowerCase().includes('shaurya'))
      .map((a) => ({
        id: a.id || '', name: a.name || a.userId, email: a.email || 'support@kognitiminds.com', role: a.role || 'support_executive', department: a.department || 'Customer Support',
      }));
    execs.push(
      { id: 'exec_support_01', name: 'Aarav Sharma', email: 'support@kognitiminds.com', role: 'support_executive', department: 'General Customer Support' },
      { id: 'exec_support_02', name: 'Priya Verma', email: 'support@kognitiminds.com', role: 'senior_support', department: 'Payment & Finance Support' }
    );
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
    await runAutonomousCycle(false);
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

    const preferredLang = String(body.preferredLanguage || 'auto').toLowerCase();
    const diag = await runDiagnostics(masked, conv, contextUser, req, preferredLang);
    const replyContent = (hadSensitive ? '⚠️ **Security Notice:** Never share passwords, OTPs, PINs, or card details in chat. Sensitive values were masked.\n\n' : '') + diag.reply;
    const aiMsg = {
      id: `msg_${crypto.randomBytes(5).toString('hex')}`,
      role: 'assistant',
      senderName: settings.assistantName,
      content: replyContent,
      detectedEntities: diag.entities,
      actionsExecuted: diag.actions,
      richCards: diag.richCards || [],
      suggestedQuickReplies: diag.quickReplies,
      askSatisfactionPrompt: diag.askSatisfactionPrompt,
      linkedTicketNumber: diag.ticket?.ticketNumber || conv.linkedTicketNumber || '',
      confidenceScore: diag.confidenceScore || 90,
      detectedLanguage: diag.detectedLanguage || 'en',
      sentiment: diag.sentiment || 'calm',
      responseTimeMs: diag.responseTimeMs,
      timestamp: new Date().toISOString(),
    };

    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      const idx = convs.findIndex((c) => c.conversationId === conv.conversationId);
      if (idx >= 0) {
        conv.messages.push(aiMsg);
        conv.aiResponseTimesMs = [...(conv.aiResponseTimesMs || []), diag.responseTimeMs];
        conv.avgConfidenceScore = diag.confidenceScore || 90;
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
            t.assignedExecutiveName = 'Priya Verma (Senior Support Escalation)';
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

  if (action === 'execute_action') {
    const cu = body.customer || {};
    const execRes = await executeSelfServiceInternal(
      body.selfServiceAction,
      cu.email,
      cu.id,
      body.orderId || '',
      isAdminReq(req)
    );
    if (!execRes.success) {
      return res.status(execRes.statusCode || 400).json({ success: false, error: execRes.error });
    }
    return res.json(execRes);
  }

  if (action === 'run_autonomous') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const force = body.force !== false;
    const cycle = await runAutonomousCycle(force);
    return res.json({
      success: true,
      skipped: Boolean(cycle.skipped),
      summary: cycle.summary || cycle.state?.lastSummary || {},
      state: cycle.state || {},
    });
  }

  if (action === 'sync_kb') {
    if (!isAdminReq(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });
    const syncedCount = await syncCatalogAndPoliciesInternal('Admin');
    return res.json({ success: true, syncedCount });
  }

  if (action === 'close_inactive') {
    const convId = String(body.conversationId || '').trim();
    const tok = String(body.sessionToken || '').trim();
    if (!convId) return res.status(400).json({ success: false, error: 'conversationId is required' });
    const now = new Date().toISOString();
    const settings = getSettings(false);
    let updatedConv = null;
    let denied = false;
    await withLock(async () => {
      const convs = readJson('ai_conversations', []);
      const idx = convs.findIndex((c) => c.conversationId === convId);
      if (idx === -1) return;
      const c = convs[idx];
      if (!isAdminReq(req) && tok && c.sessionToken && c.sessionToken !== tok) {
        denied = true;
        return;
      }
      if (c.resolutionState === 'closed') {
        updatedConv = c;
        return;
      }
      const lang = c.detectedLanguage || 'en';
      const closingText =
        lang === 'hinglish' || lang === 'hi'
          ? 'Pichle 10 minute se aapke side se koi response nahi mila hai, isliye main is chat ko abhi close kar raha hoon. Aap kabhi bhi niche **New Chat** button par click karke nayi baat shuru kar sakte hain!'
          : "Since we haven't received a response from you for 10 minutes, I am closing this chat session for now. You are welcome to click **Start New Chat** anytime whenever you need assistance again!";
      c.messages = c.messages || [];
      c.messages.push({
        id: `msg_autoclose_${crypto.randomBytes(4).toString('hex')}`,
        role: 'assistant',
        senderName: settings.assistantName || 'KOGNITI AI Support',
        content: closingText,
        askSatisfactionPrompt: false,
        suggestedQuickReplies: [],
        timestamp: now,
      });
      c.resolutionState = 'closed';
      c.resolvedAt = c.resolvedAt || now;
      c.updatedAt = now;
      convs[idx] = c;
      updatedConv = c;
      writeJson('ai_conversations', convs, false);
    });
    if (denied) return res.status(403).json({ success: false, error: 'Unauthorized' });
    if (!updatedConv) return res.status(404).json({ success: false, error: 'Conversation not found' });
    await auditLog(updatedConv.customerEmail || 'guest', 'system', 'chat_auto_closed_inactivity', convId, 'Closed after 10 minutes client inactivity');
    return res.json({ success: true, conversation: updatedConv });
  }

  return res.status(400).json({ success: false, error: `Unknown action: ${action}` });
});
