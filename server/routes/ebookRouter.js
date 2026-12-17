/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express E-Books Router
 * Mirrors api/ebooks.php for local development (`npm start` / Vite proxy) & Node hosting.
 */

import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { persistentStore } from '../storage/persistentStore.js';
import { dispatchOrderSaleAlertsNode } from './orderAlertRouter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../..');
const STORAGE_DIR = path.join(ROOT_DIR, 'data', 'storage');
const PRIVATE_PDF_DIR = path.join(STORAGE_DIR, 'ebooks_private');
const BACKUP_PDF_DIR = path.join(STORAGE_DIR, 'ebooks_backups');
const INVOICE_PDF_DIR = path.join(STORAGE_DIR, 'ebooks_invoices');

for (const d of [STORAGE_DIR, PRIVATE_PDF_DIR, BACKUP_PDF_DIR, INVOICE_PDF_DIR]) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

export const ebookRouter = express.Router();

// In-process async mutex queue for atomic invoice numbering & webhook idempotency
let lockChain = Promise.resolve();
const withLock = (fn) => {
  const next = lockChain.then(() => fn());
  lockChain = next.catch(() => {});
  return next;
};

const getSigningSecret = () => {
  if (process.env.EBOOK_SIGNING_SECRET) return process.env.EBOOK_SIGNING_SECRET.trim();
  if (process.env.RAZORPAY_KEY_SECRET) {
    return crypto.createHash('sha256').update(`km_ebook_hmac_${process.env.RAZORPAY_KEY_SECRET.trim()}`).digest('hex');
  }
  const keyFile = path.join(STORAGE_DIR, '.ebook_signing_key');
  if (fs.existsSync(keyFile)) {
    const v = fs.readFileSync(keyFile, 'utf8').trim();
    if (v.length >= 32) return v;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(keyFile, generated, 'utf8');
  return generated;
};

const base64UrlEncode = (str) => Buffer.from(str, 'utf8').toString('base64url');
const base64UrlDecode = (str) => Buffer.from(str, 'base64url').toString('utf8');

const createSignedToken = (payload, ttlSeconds) => {
  const full = { ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + Math.max(60, ttlSeconds) };
  const b64 = base64UrlEncode(JSON.stringify(full));
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(b64).digest('hex');
  return `${b64}.${sig}`;
};

const verifySignedToken = (token) => {
  if (!token || !token.includes('.')) return null;
  const [b64, sig] = token.split('.', 2);
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(b64).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(base64UrlDecode(b64));
    const now = Math.floor(Date.now() / 1000);
    return { expired: !data.exp || now > data.exp, data };
  } catch {
    return null;
  }
};

const isAdminAuthorized = (req) => {
  const auth = String(req.headers.authorization || '').toLowerCase();
  const role = String(req.headers['x-admin-role'] || req.query.admin_role || req.query.role || '').toLowerCase();
  return auth.includes('admin') || auth.includes('super_admin') || role === 'admin' || role === 'super_admin';
};

const STATE_CODE_MAP = {
  'jammu and kashmir': '01', 'jammu & kashmir': '01', 'himachal pradesh': '02', punjab: '03', chandigarh: '04',
  uttarakhand: '05', haryana: '06', delhi: '07', 'new delhi': '07', 'nct of delhi': '07', rajasthan: '08',
  'uttar pradesh': '09', up: '09', bihar: '10', sikkim: '11', 'arunachal pradesh': '12', nagaland: '13',
  manipur: '14', mizoram: '15', tripura: '16', meghalaya: '17', assam: '18', 'west bengal': '19',
  jharkhand: '20', odisha: '21', orissa: '21', chhattisgarh: '22', 'madhya pradesh': '23', gujarat: '24',
  'daman and diu': '26', maharashtra: '27', karnataka: '29', goa: '30', lakshadweep: '31', kerala: '32',
  'tamil nadu': '33', puducherry: '34', 'andaman and nicobar islands': '35', telangana: '36', 'andhra pradesh': '37', ladakh: '38',
};

const resolveStateCode = (stateName, explicit) => {
  if (explicit && /^[0-9]{2}$/.test(explicit)) return explicit;
  return STATE_CODE_MAP[String(stateName || '').trim().toLowerCase()] || '99';
};

const getCompanyDetails = () => {
  const defaults = {
    legal_name: 'KOGNITI MINDS PRIVATE LIMITED',
    cin: 'U46496UP2024PTC213997',
    pan: 'AALCK4750F',
    gstin: '09AALCK4750F1ZC',
    gst_state: 'Uttar Pradesh',
    gst_state_code: '09',
    address_line_1: 'Panchsheel Green 2, Greater Noida West',
    address_line_2: 'Sector 16B',
    city: 'Greater Noida West',
    state: 'Uttar Pradesh',
    country: 'India',
    pincode: '201306',
    support_email: 'support@kognitiminds.com',
    accounts_email: 'accounts@kognitiminds.com',
    support_phone: '+91 99991 44474',
    website: 'https://www.kognitiminds.com',
  };
  const saved = persistentStore.getAll('company_settings');
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...defaults, ...saved } : defaults;
};

const getSettings = () => {
  const defaults = {
    id: 'ebook_settings_primary',
    defaultGstRate: 0,
    defaultHsnSacCode: '4901',
    priceIncludesGst: true,
    taxClassificationNote: 'Digital publications & e-books tax classification must be reviewed by the company tax professional before production.',
    taxVerifiedByProfessional: false,
    invoicePrefix: 'KM/EBK/2026-27',
    creditNotePrefix: 'CN/EBK/2026-27',
    downloadLinkExpiryMinutes: 30,
    emailLinkExpiryHours: 72,
    maxDownloadsPerHour: 20,
    autoApproveVerifiedReviews: true,
    sendOrderConfirmationEmail: true,
    sendInvoiceEmail: true,
    sendRefundEmail: true,
  };
  const saved = persistentStore.getAll('ebook_settings');
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? { ...defaults, ...saved } : defaults;
};

const sanitizeBookForPublic = (b) => {
  if (!b) return b;
  const { privateFileMeta, ...rest } = b;
  return {
    ...rest,
    hasPrivateFile: Boolean(privateFileMeta?.storedName || privateFileMeta?.seedFileName),
    fileSizeBytes: privateFileMeta?.fileSize || 0,
  };
};

const ensurePrivatePdfAvailable = (book) => {
  const meta = book?.privateFileMeta || {};
  const stored = path.basename(meta.storedName || meta.seedFileName || '');
  if (!stored) return null;
  const priv = path.join(PRIVATE_PDF_DIR, stored);
  if (fs.existsSync(priv)) return priv;
  const bkp = path.join(BACKUP_PDF_DIR, path.basename(meta.backupName || `backup_${stored}`));
  if (fs.existsSync(bkp)) {
    fs.copyFileSync(bkp, priv);
    return priv;
  }
  const seed = path.join(ROOT_DIR, 'api', 'seeds', 'ebooks_files', path.basename(meta.seedFileName || stored));
  if (fs.existsSync(seed)) {
    fs.copyFileSync(seed, priv);
    fs.copyFileSync(seed, bkp);
    return priv;
  }
  return null;
};

const pdfEsc = (s) => String(s || '').replace(/[^\x20-\x7E]/g, ' ').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const numberToIndianWords = (amount) => {
  const num = Number(amount || 0);
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';
  const w1 = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const w2 = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const c2 = (n) => (n < 20 ? w1[n] : `${w2[Math.floor(n / 10)]} ${w1[n % 10]}`.trim());
  const conv = (n) => {
    if (!n) return '';
    const parts = [];
    if (n >= 10000000) { parts.push(`${conv(Math.floor(n / 10000000))} Crore`); n %= 10000000; }
    if (n >= 100000) { parts.push(`${conv(Math.floor(n / 100000))} Lakh`); n %= 100000; }
    if (n >= 1000) { parts.push(`${conv(Math.floor(n / 1000))} Thousand`); n %= 1000; }
    if (n >= 100) { parts.push(`${w1[Math.floor(n / 100)]} Hundred`); n %= 100; }
    if (n > 0) parts.push(c2(n));
    return parts.join(' ').trim();
  };
  return `Rupees ${rupees > 0 ? conv(rupees) : 'Zero'}${paise > 0 ? ` and ${c2(paise)} Paise` : ''} Only`;
};

const pdfWrapLines = (str, maxChars = 60, maxLines = 2) => {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const out = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w.slice(0, maxChars);
    else if (cur.length + 1 + w.length <= maxChars) cur += ` ${w}`;
    else {
      out.push(cur);
      cur = w.slice(0, maxChars);
      if (out.length >= maxLines - 1) break;
    }
  }
  if (cur && out.length < maxLines) out.push(cur);
  return out.length ? out.slice(0, maxLines) : [''];
};

const generateGstInvoicePdf = (invoice, isCreditNote = false) => {
  const company = invoice.sellerDetails || getCompanyDetails();
  const cust = invoice.customerDetails || {};
  const addr = invoice.billingAddress || {};
  const docTitle = isCreditNote ? 'GST CREDIT NOTE' : 'GST TAX INVOICE';
  const docNo = isCreditNote ? (invoice.creditNoteNumber || `CN-${invoice.invoiceNumber}`) : invoice.invoiceNumber;
  const docDate = new Date(isCreditNote ? (invoice.creditedAt || Date.now()) : (invoice.invoiceDate || invoice.createdAt || Date.now())).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const companyAddr = [company.address_line_1, company.address_line_2, `${company.state || 'Uttar Pradesh'} - ${company.pincode || '201306'}`, 'India'].filter(Boolean).join(', ');
  const custAddr = [addr.street, addr.city, `${addr.state || ''} - ${addr.pincode || ''}`].filter(Boolean).join(', ');

  const compAddrLines = pdfWrapLines(`Reg. Office: ${companyAddr}`, 62, 2);
  const buyerAddrLines = pdfWrapLines(`Billing Address: ${custAddr}`, 86, 2);
  const placeLine = `Place of Supply: ${addr.state || ''} (Code: ${addr.stateCode || '09'})   |   GSTIN: ${invoice.customerGstin || 'Unregistered (B2C)'}`;
  const contactLine = `Email: ${cust.email || ''}   |   Mobile: ${cust.phone || ''}`;

  const lines = [
    '0.357 0.173 0.282 rg', '36 730 523 76 re f', '1 1 1 rg',
    `BT /F2 14 Tf 48 786 Td (${pdfEsc(company.legal_name || 'KOGNITI MINDS PRIVATE LIMITED')}) Tj ET`,
    `BT /F1 8 Tf 48 770 Td (${pdfEsc(`CIN: ${company.cin}  |  PAN: ${company.pan}  |  GSTIN: ${company.gstin}`)}) Tj ET`,
    `BT /F1 8 Tf 48 756 Td (${pdfEsc(compAddrLines[0])}) Tj ET`,
    ...(compAddrLines[1] ? [`BT /F1 8 Tf 48 744 Td (${pdfEsc(compAddrLines[1])}) Tj ET`] : []),
    `BT /F2 11 Tf 420 786 Td (${isCreditNote ? 'CREDIT NOTE' : 'TAX INVOICE'}) Tj ET`,
    'BT /F1 8 Tf 420 770 Td (Digital E-Book Supply) Tj ET',
    'BT /F1 8 Tf 420 756 Td (Original for Recipient) Tj ET',
    '0.95 0.96 0.98 rg', '36 700 523 22 re f', '0.357 0.173 0.282 rg',
    `BT /F2 10 Tf 48 707 Td (${pdfEsc(docTitle)}) Tj ET`,
    '0.85 0.88 0.92 RG 0.8 w 36 628 523 64 re S',
    '0.85 0.88 0.92 RG 0.6 w 304 628 m 304 692 l S',
    '0.09 0.14 0.23 rg',
    `BT /F2 8.5 Tf 46 675 Td (${pdfEsc(`${isCreditNote ? 'Credit Note No: ' : 'Invoice No: '}${String(docNo || '').slice(0, 32)}`)}) Tj ET`,
    `BT /F1 8.5 Tf 46 658 Td (${pdfEsc(`${isCreditNote ? 'Credit Note Date: ' : 'Invoice Date: '}${docDate}`)}) Tj ET`,
    `BT /F1 8.5 Tf 46 641 Td (${pdfEsc(`Order ID: ${String(invoice.orderNumber || '').slice(0, 34)}`)}) Tj ET`,
    `BT /F1 8.5 Tf 314 675 Td (${pdfEsc(`Supplier State: ${company.gst_state || 'Uttar Pradesh'} (Code: ${company.gst_state_code || '09'})`)}) Tj ET`,
    `BT /F1 8.5 Tf 314 658 Td (${pdfEsc(`Payment Ref: ${String(invoice.paymentId || 'Verified').slice(0, 32)}`)}) Tj ET`,
    `BT /F1 8.5 Tf 314 641 Td (${pdfEsc(isCreditNote ? `Ref Invoice: ${String(invoice.invoiceNumber || '').slice(0, 30)}` : `Support: ${String(company.support_email || '').slice(0, 34)}`)}) Tj ET`,
    '0.85 0.88 0.92 RG 0.8 w 36 520 523 98 re S', '0.357 0.173 0.282 rg',
    'BT /F2 8.5 Tf 46 602 Td (BILLED TO / RECIPIENT DETAILS) Tj ET', '0.09 0.14 0.23 rg',
    `BT /F2 10 Tf 46 586 Td (${pdfEsc(String(cust.name || 'Customer').slice(0, 60))}) Tj ET`,
    `BT /F1 8.2 Tf 46 571 Td (${pdfEsc(buyerAddrLines[0])}) Tj ET`,
    ...(buyerAddrLines[1] ? [`BT /F1 8.2 Tf 46 559 Td (${pdfEsc(buyerAddrLines[1])}) Tj ET`] : []),
    `BT /F1 8.2 Tf 46 543 Td (${pdfEsc(placeLine.slice(0, 88))}) Tj ET`,
    `BT /F1 8.2 Tf 46 529 Td (${pdfEsc(contactLine.slice(0, 88))}) Tj ET`,
    '0.043 0.137 0.282 rg', '36 486 523 24 re f', '1 1 1 rg',
    'BT /F2 8 Tf 42 495 Td (S.No) Tj ET', 'BT /F2 8 Tf 68 495 Td (E-Book Title & Description) Tj ET',
    'BT /F2 8 Tf 264 495 Td (HSN/SAC) Tj ET', 'BT /F2 8 Tf 318 495 Td (Qty) Tj ET',
    'BT /F2 8 Tf 348 495 Td (Taxable) Tj ET', 'BT /F2 8 Tf 416 495 Td (GST%) Tj ET',
    'BT /F2 8 Tf 454 495 Td (Tax Amt) Tj ET', 'BT /F2 8 Tf 506 495 Td (Total INR) Tj ET',
  ];

  let y = 466;
  (invoice.items || []).forEach((it, idx) => {
    const taxAmt = Number(it.cgst || 0) + Number(it.sgst || 0) + Number(it.igst || 0);
    const titleLines = pdfWrapLines(String(it.title || 'Digital E-Book (PDF)'), 36, 2);
    lines.push(
      `0.90 0.92 0.95 RG 0.5 w 36 ${y - 24} 523 36 re S`, '0.09 0.14 0.23 rg',
      `BT /F1 8 Tf 46 ${y} Td (${idx + 1}) Tj ET`,
      `BT /F2 8 Tf 68 ${y} Td (${pdfEsc(titleLines[0])}) Tj ET`,
      ...(titleLines[1] ? [`BT /F2 8 Tf 68 ${y - 11} Td (${pdfEsc(titleLines[1])}) Tj ET`] : []),
      `BT /F1 8 Tf 264 ${y} Td (${pdfEsc(it.hsnSacCode || '4901')}) Tj ET`,
      `BT /F1 8 Tf 322 ${y} Td (${it.quantity || 1}) Tj ET`,
      `BT /F1 8 Tf 348 ${y} Td (${pdfEsc(Number(it.taxableValue || 0).toFixed(2))}) Tj ET`,
      `BT /F1 8 Tf 418 ${y} Td (${pdfEsc(`${it.gstRate || 0}%`)}) Tj ET`,
      `BT /F1 8 Tf 454 ${y} Td (${pdfEsc(taxAmt.toFixed(2))}) Tj ET`,
      `BT /F2 8 Tf 506 ${y} Td (${pdfEsc(Number(it.total || 0).toFixed(2))}) Tj ET`
    );
    y -= 38;
  });

  const sumY = Math.min(y - 12, 412);
  const grandAmt = Number(isCreditNote ? (invoice.refundAmount ?? invoice.grandTotal) : invoice.grandTotal || 0);
  const wordsLines = pdfWrapLines(numberToIndianWords(grandAmt), 46, 3);
  let wordY = sumY - 26;
  const wordOps = wordsLines.map((wl) => {
    const op = `BT /F1 8.2 Tf 36 ${wordY} Td (${pdfEsc(wl)}) Tj ET`;
    wordY -= 12;
    return op;
  });

  lines.push(
    '0.97 0.98 0.99 rg', `310 ${sumY - 108} 249 116 re f`, '0.85 0.88 0.92 RG 0.8 w', `310 ${sumY - 108} 249 116 re S`, '0.09 0.14 0.23 rg',
    `BT /F1 8.5 Tf 322 ${sumY - 12} Td (Taxable Value:) Tj ET`,
    `BT /F1 8.5 Tf 466 ${sumY - 12} Td (${pdfEsc(`INR ${Number(invoice.taxableAmount || 0).toFixed(2)}`)}) Tj ET`,
    ...(invoice.isInterState
      ? [
          `BT /F1 8.5 Tf 322 ${sumY - 30} Td (IGST:) Tj ET`,
          `BT /F1 8.5 Tf 466 ${sumY - 30} Td (${pdfEsc(`INR ${Number(invoice.igst || 0).toFixed(2)}`)}) Tj ET`,
        ]
      : [
          `BT /F1 8.5 Tf 322 ${sumY - 30} Td (CGST:) Tj ET`,
          `BT /F1 8.5 Tf 466 ${sumY - 30} Td (${pdfEsc(`INR ${Number(invoice.cgst || 0).toFixed(2)}`)}) Tj ET`,
          `BT /F1 8.5 Tf 322 ${sumY - 48} Td (SGST:) Tj ET`,
          `BT /F1 8.5 Tf 466 ${sumY - 48} Td (${pdfEsc(`INR ${Number(invoice.sgst || 0).toFixed(2)}`)}) Tj ET`,
        ]),
    `BT /F1 8.5 Tf 322 ${sumY - 66} Td (Total GST:) Tj ET`,
    `BT /F1 8.5 Tf 466 ${sumY - 66} Td (${pdfEsc(`INR ${Number(invoice.totalGst || 0).toFixed(2)}`)}) Tj ET`,
    '0.357 0.173 0.282 rg', `310 ${sumY - 108} 249 26 re f`, '1 1 1 rg',
    `BT /F2 9.5 Tf 322 ${sumY - 98} Td (${isCreditNote ? 'Total Credited:' : 'Grand Total:'}) Tj ET`,
    `BT /F2 9.5 Tf 464 ${sumY - 98} Td (${pdfEsc(`INR ${grandAmt.toFixed(2)}`)}) Tj ET`,
    '0.09 0.14 0.23 rg',
    `BT /F2 8.5 Tf 36 ${sumY - 12} Td (Amount Chargeable in Words:) Tj ET`,
    ...wordOps,
    `BT /F1 8 Tf 36 ${sumY - 74} Td (${pdfEsc(isCreditNote ? `Credit Reason: ${String(invoice.refundReason || '').slice(0, 44)}` : 'Supply Mode: Instant Digital PDF Delivery')}) Tj ET`,
    '0.85 0.88 0.92 RG 0.8 w 36 144 m 559 144 l S',
    '0.09 0.14 0.23 rg',
    'BT /F2 8.2 Tf 36 128 Td (Declaration:) Tj ET',
    '0.40 0.45 0.53 rg',
    'BT /F1 7.8 Tf 36 115 Td (Certified that the particulars given above are true and) Tj ET',
    'BT /F1 7.8 Tf 36 104 Td (correct under applicable Indian GST laws & rules.) Tj ET',
    '0.09 0.14 0.23 rg',
    'BT /F2 8.5 Tf 378 128 Td (For KOGNITI MINDS PRIVATE LIMITED) Tj ET',
    '0.55 0.60 0.68 RG 0.7 w 378 96 m 550 96 l S',
    'BT /F1 7.8 Tf 378 84 Td (Authorized Signatory (Computer Generated)) Tj ET',
    '0.85 0.88 0.92 RG 0.6 w 36 60 m 559 60 l S',
    '0.45 0.50 0.58 rg',
    `BT /F1 7.5 Tf 36 44 Td (${pdfEsc(`Contact: ${company.support_email || 'support@kognitiminds.com'}  |  Tel: ${company.support_phone || '+91 99991 44474'}  |  ${company.website || 'www.kognitiminds.com'}`)}) Tj ET`
  );

  const streamContent = lines.join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [5 0 R] /Count 1 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>',
    `<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
};

const sendTransactionalEmail = async (toEmail, subject, html, attachments = []) => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return { sent: false, reason: 'RESEND_API_KEY not configured' };
  const from = (process.env.EMAIL_FROM || 'Kogniti Minds Digital Press <security@kognitiminds.com>').replace(/^["']|["']$/g, '');
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [toEmail], subject, html, attachments }),
    });
    return { sent: resp.ok };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
};

const resolveRzpEnv = (key) => {
  const direct = (process.env[key] || (key === 'RAZORPAY_KEY_ID' ? process.env.VITE_RAZORPAY_KEY_ID : '') || '').trim();
  if (direct) return direct;
  try {
    const vaultFile = path.join(STORAGE_DIR, '.razorpay_secrets.json');
    if (fs.existsSync(vaultFile)) {
      const vault = JSON.parse(fs.readFileSync(vaultFile, 'utf8')) || {};
      if (vault[key]) return String(vault[key]).trim();
    }
  } catch {}
  return '';
};

const verifyRazorpayPaymentOnServer = async (paymentId, expectedPaise) => {
  const keyId = resolveRzpEnv('RAZORPAY_KEY_ID');
  const keySecret = resolveRzpEnv('RAZORPAY_KEY_SECRET');
  if (!keyId || !keySecret) return { verified: false, error: 'Razorpay credentials not configured' };
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  try {
    const resp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!resp.ok) return { verified: false, error: 'Unable to fetch payment from Razorpay API' };
    let data = await resp.json();
    if (data.status === 'authorized') {
      const capRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: expectedPaise, currency: 'INR' }),
      });
      if (capRes.ok) data = await capRes.json();
    }
    if (data.status !== 'captured') return { verified: false, error: 'Payment not captured' };
    if (Number(data.amount) !== Number(expectedPaise)) return { verified: false, error: 'Payment amount mismatch' };
    return { verified: true, payment: data };
  } catch (err) {
    return { verified: false, error: err.message };
  }
};

const finalizePaidEbookOrder = async (orderId, paymentData, baseSite = 'https://www.kognitiminds.com') => {
  return withLock(async () => {
    const orders = persistentStore.getAll('ebook_orders') || [];
    const idx = orders.findIndex(
      (o) => o.id === orderId || o.orderNumber === orderId || (paymentData.razorpayOrderId && o.razorpayOrderId === paymentData.razorpayOrderId)
    );
    if (idx === -1) return { success: false, error: 'Order not found' };
    const order = orders[idx];
    const invoices = persistentStore.getAll('ebook_invoices') || [];

    if (order.paymentStatus === 'paid' && order.invoiceId) {
      return { success: true, alreadyProcessed: true, order, invoice: invoices.find((i) => i.id === order.invoiceId) || null };
    }
    if (paymentData.webhookEventId && (order.processedWebhookEvents || []).includes(paymentData.webhookEventId)) {
      return { success: true, alreadyProcessed: true, order };
    }

    const settings = getSettings();
    const company = getCompanyDetails();
    const nowIso = new Date().toISOString();

    const counters = persistentStore.getAll('ebook_counters') || { invoiceSeq: 0, creditNoteSeq: 0 };
    const nextSeq = Number(counters.invoiceSeq || 0) + 1;
    persistentStore.replaceAll('ebook_counters', { ...counters, invoiceSeq: nextSeq, updatedAt: nowIso });

    const invoiceNumber = `${settings.invoicePrefix || 'KM/EBK/2026-27'}/${String(nextSeq).padStart(4, '0')}`;
    const invoiceId = `ebk_inv_${Date.now()}_${nextSeq}`;
    const itemsForOrder = (persistentStore.getAll('ebook_order_items') || []).filter((it) => it.orderId === order.id);

    const invoiceRecord = {
      id: invoiceId,
      invoiceNumber,
      invoiceDate: nowIso,
      orderId: order.id,
      orderNumber: order.orderNumber,
      paymentId: paymentData.paymentId || '',
      razorpayOrderId: paymentData.razorpayOrderId || order.razorpayOrderId,
      sellerDetails: company,
      customerDetails: { name: order.customerName, email: order.customerEmail, phone: order.customerPhone },
      billingAddress: order.billingAddress,
      customerGstin: order.customerGstin || '',
      items: itemsForOrder,
      subtotal: order.subtotal,
      taxableAmount: order.taxableAmount,
      cgst: order.cgst,
      sgst: order.sgst,
      igst: order.igst,
      totalGst: order.gstAmount,
      isInterState: order.isInterState,
      grandTotal: order.grandTotal,
      status: 'issued',
      createdAt: nowIso,
    };
    persistentStore.replaceAll('ebook_invoices', [invoiceRecord, ...invoices]);

    const pdfBuf = generateGstInvoicePdf(invoiceRecord, false);
    fs.writeFileSync(path.join(INVOICE_PDF_DIR, `${invoiceId}.pdf`), pdfBuf);

    const updatedOrder = {
      ...order,
      paymentStatus: 'paid',
      orderStatus: 'completed',
      razorpayPaymentId: paymentData.paymentId || order.razorpayPaymentId,
      paymentMethod: paymentData.method || 'Razorpay',
      webhookVerified: Boolean(paymentData.fromWebhook || paymentData.apiVerified),
      invoiceId,
      invoiceNumber,
      paidAt: nowIso,
      updatedAt: nowIso,
      processedWebhookEvents: paymentData.webhookEventId
        ? Array.from(new Set([...(order.processedWebhookEvents || []), paymentData.webhookEventId]))
        : order.processedWebhookEvents || [],
    };
    orders[idx] = updatedOrder;
    persistentStore.replaceAll('ebook_orders', orders);

    const permissions = persistentStore.getAll('ebook_download_permissions') || [];
    for (const it of itemsForOrder) {
      const permId = `perm_${order.id}_${it.ebookId}`;
      if (!permissions.some((p) => p.id === permId)) {
        permissions.unshift({
          id: permId,
          userId: order.customerId || '',
          customerEmail: String(order.customerEmail).toLowerCase(),
          orderId: order.id,
          orderNumber: order.orderNumber,
          invoiceId,
          invoiceNumber,
          ebookId: it.ebookId,
          ebookTitle: it.title,
          status: 'active',
          downloadCount: 0,
          grantedAt: nowIso,
        });
      }
    }
    persistentStore.replaceAll('ebook_download_permissions', permissions);

    const emailTtl = Number(settings.emailLinkExpiryHours || 72) * 3600;
    const invToken = createSignedToken({ type: 'invoice_pdf', invoiceId, email: String(order.customerEmail).toLowerCase() }, emailTtl);
    const invUrl = `${baseSite}/api/ebooks.php?action=invoice-pdf&invoiceId=${encodeURIComponent(invoiceId)}&token=${encodeURIComponent(invToken)}`;
    const dlLinks = itemsForOrder
      .map((it) => {
        const tok = createSignedToken({ type: 'ebook_download', ebookId: it.ebookId, orderId: order.id, email: String(order.customerEmail).toLowerCase() }, emailTtl);
        return `<li><strong>${it.title}</strong> — <a href="${baseSite}/api/ebooks.php?action=download&token=${encodeURIComponent(tok)}">Download Secure PDF</a></li>`;
      })
      .join('');

    const emailAttachments = [{ filename: `${invoiceNumber.replace(/\//g, '-')}.pdf`, content: pdfBuf.toString('base64') }];
    const allBooks = persistentStore.getAll('ebooks') || [];
    let totalBytes = pdfBuf.length;
    const maxBytes = 22 * 1024 * 1024;
    const attachedBookFiles = [];
    for (const it of itemsForOrder) {
      const bk = allBooks.find((b) => b.id === it.ebookId);
      if (!bk) continue;
      const ebookFile = ensurePrivatePdfAvailable(bk);
      if (ebookFile && fs.existsSync(ebookFile)) {
        const stat = fs.statSync(ebookFile);
        if (stat.size > 0 && totalBytes + stat.size <= maxBytes) {
          const safeEbookName = `${String(bk.slug || bk.id || 'ebook').replace(/[^a-zA-Z0-9._-]/g, '-')}.pdf`;
          emailAttachments.push({ filename: safeEbookName, content: fs.readFileSync(ebookFile).toString('base64') });
          attachedBookFiles.push(safeEbookName);
          totalBytes += stat.size;
        }
      }
    }

    const emailRes = await sendTransactionalEmail(
      order.customerEmail,
      `[Kogniti Minds] Your E-Book PDF & GST Invoice ${invoiceNumber} (Order ${order.orderNumber})`,
      `<div style="font-family:Inter,Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;"><div style="background:#5B2C48;color:#FFF;padding:22px 26px;"><h2 style="margin:0;">Order & Payment Confirmed</h2></div><div style="padding:24px 26px;"><p>Dear <strong>${order.customerName}</strong>,</p><p>Your payment for Order <strong>${order.orderNumber}</strong> is verified. Your E-Book PDF${attachedBookFiles.length ? ` (${attachedBookFiles.join(', ')})` : ''} and GST Invoice <strong>${invoiceNumber}</strong> are attached directly to this email.</p><ul>${dlLinks}</ul><p><a href="${baseSite}/my-library">Open My Library</a> | <a href="${invUrl}">Download GST Invoice PDF</a></p></div></div>`,
      emailAttachments
    );

    updatedOrder.emailSent = emailRes.sent;
    orders[idx] = updatedOrder;
    persistentStore.replaceAll('ebook_orders', orders);

    // Trigger Admin E-Book Sale Alert (Email + WhatsApp)
    try {
      const itemSummary = itemsForOrder.map((it) => `${it.quantity || 1}x ${it.title || 'E-Book'}`).join(', ') || 'Digital E-Book PDF';
      await dispatchOrderSaleAlertsNode({
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderType: 'ebook',
        customerName: order.customerName || 'Customer',
        customerEmail: order.customerEmail || '',
        customerPhone: order.customerPhone || '',
        totalAmount: Number(order.grandTotal || 0),
        itemsSummary: itemSummary,
        paymentId: order.razorpayPaymentId || '',
        invoiceNumber,
      }, false);
    } catch {}

    return { success: true, alreadyProcessed: false, order: updatedOrder, invoice: invoiceRecord, emailSent: emailRes.sent };
  });
};

const handleAction = async (req, res) => {
  const action = String(req.params.action || req.query.action || '');
  const body = req.body || {};

  if (req.method === 'GET' && action === 'catalog') {
    const books = (persistentStore.getAll('ebooks') || []).filter((b) => b.isPublished !== false).map(sanitizeBookForPublic);
    const categories = persistentStore.getAll('ebook_categories') || [];
    const reviews = (persistentStore.getAll('ebook_reviews') || []).filter((r) => r.status === 'approved');
    const settings = getSettings();
    return res.json({ success: true, books, categories, reviews, settings });
  }

  if (req.method === 'GET' && action === 'book') {
    const idOrSlug = String(req.query.id || req.query.slug || req.query.idOrSlug || '');
    const book = (persistentStore.getAll('ebooks') || []).find((b) => b.id === idOrSlug || b.slug === idOrSlug);
    if (!book || (book.isPublished === false && !isAdminAuthorized(req))) return res.status(404).json({ success: false, error: 'E-Book not found' });
    const reviews = (persistentStore.getAll('ebook_reviews') || []).filter((r) => r.ebookId === book.id && r.status === 'approved');
    return res.json({ success: true, book: sanitizeBookForPublic(book), reviews });
  }

  if (req.method === 'GET' && action === 'preview') {
    const id = String(req.query.id || '');
    const book = (persistentStore.getAll('ebooks') || []).find((b) => b.id === id || b.slug === id);
    if (!book || !book.samplePreviewUrl) return res.status(404).json({ success: false, error: 'Preview unavailable' });
    const rel = book.samplePreviewUrl.replace(/^\/+/, '').split('?')[0];
    const fp = path.join(ROOT_DIR, 'public', rel);
    if (fs.existsSync(fp)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(fp)}"`);
      return res.sendFile(fp);
    }
    return res.redirect(book.samplePreviewUrl);
  }

  if (req.method === 'POST' && action === 'create-order') {
    const { ebookId, customerName, customerEmail, customerPhone, customerId = '', billingAddress = {}, customerGstin = '' } = body;
    if (!ebookId || !customerName || !customerEmail || !customerPhone) {
      return res.status(400).json({ success: false, error: 'Name, email, and mobile number are required.' });
    }
    if (!String(customerId || '').trim()) {
      return res.status(401).json({ success: false, error: 'Account login is compulsory before purchasing an E-Book. Please sign in or create an account.' });
    }
    const cleanGstin = String(customerGstin || '').trim().toUpperCase();
    if (cleanGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(cleanGstin)) {
      return res.status(400).json({ success: false, error: 'Invalid GSTIN format.' });
    }
    const book = (persistentStore.getAll('ebooks') || []).find((b) => b.id === ebookId && b.isPublished !== false);
    if (!book) return res.status(404).json({ success: false, error: 'E-Book unavailable' });

    const settings = getSettings();
    const company = getCompanyDetails();
    const sellingPrice = Number((book.sellingPrice ?? book.mrp ?? 0).toFixed(2));
    const gstRate = Number(book.gstRate ?? settings.defaultGstRate ?? 0);
    const hsnSacCode = String(book.hsnSacCode || settings.defaultHsnSacCode || '4901');
    const priceIncludesGst = book.priceIncludesGst ?? settings.priceIncludesGst ?? true;

    let taxableAmount, gstAmount, grandTotal;
    if (priceIncludesGst) {
      grandTotal = sellingPrice;
      taxableAmount = gstRate > 0 ? Number((sellingPrice / (1 + gstRate / 100)).toFixed(2)) : sellingPrice;
      gstAmount = Number((grandTotal - taxableAmount).toFixed(2));
    } else {
      taxableAmount = sellingPrice;
      gstAmount = gstRate > 0 ? Number((taxableAmount * (gstRate / 100)).toFixed(2)) : 0;
      grandTotal = Number((taxableAmount + gstAmount).toFixed(2));
    }
    const buyerState = String(billingAddress.state || 'Uttar Pradesh').trim();
    const buyerStateCode = resolveStateCode(buyerState, billingAddress.stateCode);
    const isInterState = buyerStateCode !== String(company.gst_state_code || '09');
    const cgst = isInterState ? 0 : Number((gstAmount / 2).toFixed(2));
    const sgst = isInterState ? 0 : Number((gstAmount - cgst).toFixed(2));
    const igst = isInterState ? gstAmount : 0;

    const orderId = `ebk_ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const orderNumber = `KM-EBK-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const amountPaise = Math.round(grandTotal * 100);

    const keyId = resolveRzpEnv('RAZORPAY_KEY_ID');
    const keySecret = resolveRzpEnv('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) {
      return res.status(500).json({
        success: false,
        error: 'Razorpay API secret is not configured on the server yet. Open /admin > Razorpay Gateway to verify and save your Key Secret.',
      });
    }
    let razorpayOrderId = '';
    let rzpErr = '';
    try {
      const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: orderNumber.slice(0, 40), notes: { orderId, orderNumber, ebookId: book.id } }),
      });
      const rData = await rRes.json().catch(() => ({}));
      if (rRes.ok) razorpayOrderId = rData.id || '';
      else rzpErr = rData?.error?.description || `HTTP ${rRes.status}`;
    } catch (e) {
      rzpErr = e?.message || 'Network failure';
    }
    if (!razorpayOrderId) return res.status(502).json({ success: false, error: `Unable to initialize Razorpay order: ${rzpErr || 'Unknown gateway error'}` });

    const nowIso = new Date().toISOString();
    const newOrder = {
      id: orderId, orderNumber, customerId, customerName, customerEmail: customerEmail.trim().toLowerCase(), customerPhone,
      billingAddress: { street: billingAddress.street || '', city: billingAddress.city || '', state: buyerState, stateCode: buyerStateCode, pincode: billingAddress.pincode || '' },
      customerGstin: cleanGstin, paymentGateway: 'razorpay', razorpayOrderId, razorpayPaymentId: '', paymentStatus: 'pending', orderStatus: 'pending',
      subtotal: sellingPrice, taxableAmount, gstRate, gstAmount, cgst, sgst, igst, isInterState, grandTotal,
      webhookVerified: false, processedWebhookEvents: [], createdAt: nowIso, updatedAt: nowIso,
    };
    const newItem = {
      id: `ebk_item_${Date.now()}`, orderId, orderNumber, ebookId: book.id, title: book.title, author: book.author,
      hsnSacCode, quantity: 1, unitPrice: sellingPrice, taxableValue: taxableAmount, gstRate, cgst, sgst, igst, total: grandTotal,
    };

    await withLock(() => {
      persistentStore.replaceAll('ebook_orders', [newOrder, ...(persistentStore.getAll('ebook_orders') || [])]);
      persistentStore.replaceAll('ebook_order_items', [newItem, ...(persistentStore.getAll('ebook_order_items') || [])]);
    });

    return res.json({ success: true, order: newOrder, item: newItem, razorpayOrderId, amountPaise, currency: 'INR', keyId });
  }

  if (req.method === 'POST' && action === 'verify-payment') {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
    const order = (persistentStore.getAll('ebook_orders') || []).find((o) => o.id === orderId && o.razorpayOrderId === razorpay_order_id);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    const keySecret = resolveRzpEnv('RAZORPAY_KEY_SECRET');
    const expected = crypto.createHmac('sha256', keySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest('hex');
    if (expected !== razorpay_signature) return res.status(400).json({ success: false, error: 'Signature verification failed' });

    const apiCheck = await verifyRazorpayPaymentOnServer(razorpay_payment_id, Math.round(order.grandTotal * 100));
    if (!apiCheck.verified) return res.status(402).json({ success: false, error: apiCheck.error || 'Payment not captured' });

    const baseSite = `${req.protocol}://${req.get('host')}`;
    const final = await finalizePaidEbookOrder(order.id, { paymentId: razorpay_payment_id, razorpayOrderId: razorpay_order_id, method: apiCheck.payment?.method || 'Razorpay', apiVerified: true }, baseSite);
    if (!final.success) return res.status(500).json(final);
    const invToken = createSignedToken({ type: 'invoice_pdf', invoiceId: final.invoice.id, email: order.customerEmail }, 1800);
    return res.json({
      success: true, verified: true, order: final.order, invoice: final.invoice,
      invoicePdfUrl: `/api/ebooks.php?action=invoice-pdf&invoiceId=${encodeURIComponent(final.invoice.id)}&token=${encodeURIComponent(invToken)}`,
      emailSent: final.emailSent,
    });
  }

  if (req.method === 'POST' && action === 'webhook') {
    const webhookSecret = resolveRzpEnv('RAZORPAY_WEBHOOK_SECRET');
    const sig = req.headers['x-razorpay-signature'];
    if (webhookSecret) {
      if (!sig) return res.status(400).json({ error: 'Missing signature' });
      const expected = crypto.createHmac('sha256', webhookSecret).update(req.rawBody || JSON.stringify(body)).digest('hex');
      if (expected !== sig) return res.status(400).json({ error: 'Invalid webhook signature' });
    }
    const event = body.event;
    const eventId = req.headers['x-razorpay-event-id'] || body.event_id || `evt_${crypto.createHash('md5').update(req.rawBody || JSON.stringify(body)).digest('hex')}`;
    const paymentEntity = body.payload?.payment?.entity || {};
    const orderEntity = body.payload?.order?.entity || {};
    const rzpOrderId = paymentEntity.order_id || orderEntity.id || '';
    const rzpPaymentId = paymentEntity.id || '';

    if (event === 'payment.captured' || event === 'order.paid') {
      const matched = (persistentStore.getAll('ebook_orders') || []).find((o) => o.razorpayOrderId === rzpOrderId);
      if (matched) {
        if (!webhookSecret && rzpPaymentId) {
          const apiCheck = await verifyRazorpayPaymentOnServer(rzpPaymentId, Math.round(matched.grandTotal * 100));
          if (!apiCheck.verified) return res.status(400).json({ status: 'ignored' });
        }
        const resFin = await finalizePaidEbookOrder(matched.id, { paymentId: rzpPaymentId, razorpayOrderId: rzpOrderId, method: paymentEntity.method, fromWebhook: true, webhookEventId: eventId });
        return res.json({ status: 'ok', finalized: resFin.success, alreadyProcessed: resFin.alreadyProcessed });
      }
    }
    if (event === 'payment.failed') {
      await withLock(() => {
        const orders = persistentStore.getAll('ebook_orders') || [];
        const i = orders.findIndex((o) => o.razorpayOrderId === rzpOrderId && o.paymentStatus === 'pending');
        if (i >= 0) {
          orders[i] = { ...orders[i], paymentStatus: 'failed', orderStatus: 'failed', razorpayPaymentId: rzpPaymentId, updatedAt: new Date().toISOString() };
          persistentStore.replaceAll('ebook_orders', orders);
        }
      });
    }
    return res.json({ status: 'ok' });
  }

  if (req.method === 'GET' && action === 'order-status') {
    const orderId = String(req.query.orderId || '');
    const order = (persistentStore.getAll('ebook_orders') || []).find((o) => o.id === orderId || o.orderNumber === orderId);
    if (!order) return res.status(404).json({ success: false, error: 'Order not found' });
    const invoice = order.invoiceId ? (persistentStore.getAll('ebook_invoices') || []).find((i) => i.id === order.invoiceId) : null;
    return res.json({ success: true, order, invoice });
  }

  if (req.method === 'GET' && action === 'my-library') {
    const email = String(req.query.email || '').trim().toLowerCase();
    const userId = String(req.query.userId || '').trim();
    if (!email && !userId) return res.status(401).json({ success: false, error: 'Authentication required' });
    const settings = getSettings();
    const ttl = Number(settings.downloadLinkExpiryMinutes || 30) * 60;
    const orders = (persistentStore.getAll('ebook_orders') || []).filter((o) => (email && o.customerEmail === email) || (userId && o.customerId === userId));
    const orderMap = Object.fromEntries(orders.map((o) => [o.id, o]));
    const bookMap = Object.fromEntries((persistentStore.getAll('ebooks') || []).map((b) => [b.id, sanitizeBookForPublic(b)]));
    const invMap = Object.fromEntries((persistentStore.getAll('ebook_invoices') || []).map((i) => [i.id, i]));

    const library = (persistentStore.getAll('ebook_download_permissions') || [])
      .filter((p) => ((email && p.customerEmail === email) || (userId && p.userId === userId)) && p.status === 'active')
      .map((p) => {
        const ord = orderMap[p.orderId];
        const book = bookMap[p.ebookId];
        if (!ord || ord.paymentStatus !== 'paid' || !book) return null;
        const tok = createSignedToken({ type: 'ebook_download', ebookId: book.id, orderId: ord.id, email: p.customerEmail }, ttl);
        return {
          permissionId: p.id, ebook: book, orderId: ord.id, orderNumber: ord.orderNumber,
          invoiceId: p.invoiceId || ord.invoiceId, invoiceNumber: p.invoiceNumber || ord.invoiceNumber,
          purchasedAt: ord.paidAt || ord.createdAt, downloadCount: p.downloadCount || 0, lastDownloadedAt: p.lastDownloadedAt || null,
          downloadUrl: `/api/ebooks.php?action=download&token=${encodeURIComponent(tok)}`,
          readUrl: `/api/ebooks.php?action=download&mode=read&token=${encodeURIComponent(tok)}`,
        };
      })
      .filter(Boolean);

    const enrichedOrders = orders.map((o) => {
      const inv = o.invoiceId ? invMap[o.invoiceId] || null : null;
      let invoicePdfUrl = null;
      let creditNotePdfUrl = null;
      if (inv && o.paymentStatus !== 'pending' && o.paymentStatus !== 'failed') {
        const tok = createSignedToken({ type: 'invoice_pdf', invoiceId: inv.id, email: o.customerEmail }, ttl);
        invoicePdfUrl = `/api/ebooks.php?action=invoice-pdf&invoiceId=${encodeURIComponent(inv.id)}&token=${encodeURIComponent(tok)}`;
        if (inv.creditNoteNumber) creditNotePdfUrl = `${invoicePdfUrl}&type=credit_note`;
      }
      return { order: o, invoice: inv, invoicePdfUrl, creditNotePdfUrl };
    });

    return res.json({ success: true, library, orders: enrichedOrders });
  }

  if (req.method === 'GET' && action === 'download') {
    const token = String(req.query.token || '');
    const v = verifySignedToken(token);
    if (!v || v.expired || v.data?.type !== 'ebook_download') {
      return res.status(403).json({ success: false, error: v?.expired ? 'Download link expired.' : 'Unauthorized download link.' });
    }
    const { ebookId, orderId, email } = v.data;
    const ord = (persistentStore.getAll('ebook_orders') || []).find((o) => o.id === orderId && o.customerEmail === email && o.paymentStatus === 'paid');
    const perms = persistentStore.getAll('ebook_download_permissions') || [];
    const pIdx = perms.findIndex((p) => p.orderId === orderId && p.ebookId === ebookId && p.status === 'active');
    if (!ord || pIdx === -1) return res.status(403).json({ success: false, error: 'Forbidden: Purchase verification failed.' });
    const books = persistentStore.getAll('ebooks') || [];
    const bIdx = books.findIndex((b) => b.id === ebookId);
    if (bIdx === -1) return res.status(404).json({ success: false, error: 'E-Book not found' });
    const filePath = ensurePrivatePdfAvailable(books[bIdx]);
    if (!filePath) return res.status(500).json({ success: false, error: 'Digital file unavailable' });

    const mode = String(req.query.mode || req.query.disposition || 'download').toLowerCase();
    const isInlineRead = mode === 'read' || mode === 'inline';

    const logs = persistentStore.getAll('ebook_download_logs') || [];
    if (isInlineRead) {
      logs.unshift({ id: `dlog_${Date.now()}`, ebookId, orderId, customerEmail: email, ipAddress: req.ip, userAgent: req.headers['user-agent'] || '', action: 'read_online', reason: 'Authorized inline E-Book reader view', timestamp: new Date().toISOString() });
    } else {
      perms[pIdx] = { ...perms[pIdx], downloadCount: (perms[pIdx].downloadCount || 0) + 1, lastDownloadedAt: new Date().toISOString() };
      persistentStore.replaceAll('ebook_download_permissions', perms);
      books[bIdx] = { ...books[bIdx], totalDownloads: (books[bIdx].totalDownloads || 0) + 1 };
      persistentStore.replaceAll('ebooks', books);
      logs.unshift({ id: `dlog_${Date.now()}`, ebookId, orderId, customerEmail: email, ipAddress: req.ip, userAgent: req.headers['user-agent'] || '', action: 'download_success', reason: 'Authorized PDF stream', timestamp: new Date().toISOString() });
    }
    persistentStore.replaceAll('ebook_download_logs', logs.slice(0, 1000));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${isInlineRead ? 'inline' : 'attachment'}; filename="${books[bIdx].slug || ebookId}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(filePath);
  }

  if (req.method === 'GET' && action === 'invoice-pdf') {
    const invoiceId = String(req.query.invoiceId || '');
    const token = String(req.query.token || '');
    const isCreditNote = req.query.type === 'credit_note';
    let ok = isAdminAuthorized(req);
    let tokenEmail = '';
    if (!ok && token) {
      const v = verifySignedToken(token);
      if (v && !v.expired && v.data?.type === 'invoice_pdf' && v.data?.invoiceId === invoiceId) {
        ok = true;
        tokenEmail = v.data.email;
      }
    }
    if (!ok) return res.status(403).json({ success: false, error: 'Unauthorized' });
    const invoice = (persistentStore.getAll('ebook_invoices') || []).find((i) => i.id === invoiceId || i.invoiceNumber === invoiceId);
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });
    if (tokenEmail && invoice.customerDetails?.email?.toLowerCase() !== tokenEmail) return res.status(403).json({ success: false, error: 'Forbidden' });
    const pdf = generateGstInvoicePdf(invoice, isCreditNote);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${(isCreditNote ? invoice.creditNoteNumber : invoice.invoiceNumber).replace(/\//g, '-')}.pdf"`);
    return res.send(pdf);
  }

  if (req.method === 'POST' && action === 'submit-review') {
    const { ebookId, customerName, customerEmail = '', userId = '', rating = 5, title = '', comment } = body;
    if (!ebookId || !customerName || !comment) return res.status(400).json({ success: false, error: 'Missing required fields' });
    const books = persistentStore.getAll('ebooks') || [];
    const bIdx = books.findIndex((b) => b.id === ebookId);
    if (bIdx === -1) return res.status(404).json({ success: false, error: 'E-Book not found' });
    const cleanEmail = String(customerEmail).trim().toLowerCase();
    const paidOrderIds = new Set((persistentStore.getAll('ebook_orders') || []).filter((o) => o.customerEmail === cleanEmail && o.paymentStatus === 'paid').map((o) => o.id));
    const isVerifiedPurchase = (persistentStore.getAll('ebook_order_items') || []).some((it) => paidOrderIds.has(it.orderId) && it.ebookId === ebookId);
    const settings = getSettings();
    const status = isVerifiedPurchase && settings.autoApproveVerifiedReviews ? 'approved' : 'pending';
    const review = { id: `ebk_rev_${Date.now()}`, ebookId, ebookTitle: books[bIdx].title, userId, customerName, customerEmail: cleanEmail, rating: Math.max(1, Math.min(5, Number(rating))), title: title || 'Reader Review', comment, isVerifiedPurchase, status, createdAt: new Date().toISOString() };
    const reviews = [review, ...(persistentStore.getAll('ebook_reviews') || [])];
    persistentStore.replaceAll('ebook_reviews', reviews);
    const approved = reviews.filter((r) => r.ebookId === ebookId && r.status === 'approved');
    if (approved.length > 0) {
      books[bIdx] = { ...books[bIdx], reviewCount: approved.length, rating: Number((approved.reduce((s, r) => s + r.rating, 0) / approved.length).toFixed(1)) };
      persistentStore.replaceAll('ebooks', books);
    }
    return res.json({ success: true, review, status });
  }

  // Admin routes
  if (!isAdminAuthorized(req)) return res.status(401).json({ success: false, error: 'Unauthorized' });

  if (req.method === 'GET' && action === 'admin-overview') {
    const books = (persistentStore.getAll('ebooks') || []).map((b) => {
      const meta = b.privateFileMeta || {};
      const stored = path.basename(meta.storedName || meta.seedFileName || '');
      const privExists = stored && fs.existsSync(path.join(PRIVATE_PDF_DIR, stored));
      const seedExists = meta.seedFileName && fs.existsSync(path.join(ROOT_DIR, 'api', 'seeds', 'ebooks_files', path.basename(meta.seedFileName)));
      const bkpExists = stored && fs.existsSync(path.join(BACKUP_PDF_DIR, path.basename(meta.backupName || `backup_${stored}`)));
      return { ...b, storageHealth: { hasPrivatePdf: Boolean(privExists || seedExists), hasBackup: Boolean(bkpExists || seedExists), fileSize: meta.fileSize || 0, sha256: meta.sha256 || '', originalName: meta.originalName || '' } };
    });
    const categories = persistentStore.getAll('ebook_categories') || [];
    const orders = persistentStore.getAll('ebook_orders') || [];
    const orderItems = persistentStore.getAll('ebook_order_items') || [];
    const invoices = persistentStore.getAll('ebook_invoices') || [];
    const permissions = persistentStore.getAll('ebook_download_permissions') || [];
    const downloadLogs = persistentStore.getAll('ebook_download_logs') || [];
    const reviews = persistentStore.getAll('ebook_reviews') || [];
    const settings = getSettings();

    let totalBooksSold = 0, paidOrders = 0, grossSales = 0, gstCollected = 0, refundedAmount = 0;
    const bookMap = {};
    const monthMap = {};
    orders.forEach((o) => {
      if (o.paymentStatus === 'paid' || o.paymentStatus === 'refunded') {
        paidOrders++;
        grossSales += Number(o.grandTotal || 0);
        gstCollected += Number(o.gstAmount || 0);
        if (o.paymentStatus === 'refunded') refundedAmount += Number(o.refundAmount || o.grandTotal || 0);
        const mk = String(o.paidAt || o.createdAt).slice(0, 7);
        if (!monthMap[mk]) monthMap[mk] = { month: mk, orders: 0, grossSales: 0, gstCollected: 0, netRevenue: 0 };
        monthMap[mk].orders++;
        monthMap[mk].grossSales += Number(o.grandTotal || 0);
        monthMap[mk].gstCollected += Number(o.gstAmount || 0);
        monthMap[mk].netRevenue += o.paymentStatus === 'refunded' ? 0 : Number(o.taxableAmount || 0);
        if (o.paymentStatus === 'paid') {
          orderItems.filter((it) => it.orderId === o.id).forEach((it) => {
            totalBooksSold += Number(it.quantity || 1);
            if (!bookMap[it.ebookId]) bookMap[it.ebookId] = { ebookId: it.ebookId, title: it.title, unitsSold: 0, revenue: 0 };
            bookMap[it.ebookId].unitsSold += Number(it.quantity || 1);
            bookMap[it.ebookId].revenue += Number(it.total || 0);
          });
        }
      }
    });

    return res.json({
      success: true, books, categories, orders, orderItems, invoices, permissions, downloadLogs, reviews, settings,
      analytics: {
        totalBooksSold, totalOrders: orders.length, paidOrders,
        grossSales: Number(grossSales.toFixed(2)), gstCollected: Number(gstCollected.toFixed(2)),
        refundedAmount: Number(refundedAmount.toFixed(2)),
        netRevenue: Number(Math.max(0, grossSales - gstCollected - refundedAmount).toFixed(2)),
        bestsellingBooks: Object.values(bookMap).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 10),
        monthlySales: Object.values(monthMap).sort((a, b) => b.month.localeCompare(a.month)),
      },
    });
  }

  if (req.method === 'POST' && action === 'admin-save-book') {
    const books = persistentStore.getAll('ebooks') || [];
    const id = body.id || `ebk_${Date.now()}`;
    const idx = books.findIndex((b) => b.id === id);
    const nowIso = new Date().toISOString();
    const slug = body.slug || String(body.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    let saved;
    if (idx >= 0) {
      saved = { ...books[idx], ...body, id, slug, publisher: 'KOGNITI MINDS PRIVATE LIMITED', fileFormat: 'PDF', privateFileMeta: body.privateFileMeta || books[idx].privateFileMeta, updatedAt: nowIso };
      books[idx] = saved;
    } else {
      saved = { ...body, id, slug, publisher: 'KOGNITI MINDS PRIVATE LIMITED', fileFormat: 'PDF', rating: body.rating ?? 5, reviewCount: body.reviewCount ?? 0, totalDownloads: 0, createdAt: nowIso, updatedAt: nowIso };
      books.unshift(saved);
    }
    persistentStore.replaceAll('ebooks', books);
    return res.json({ success: true, book: saved });
  }

  if (req.method === 'POST' && action === 'admin-delete-book') {
    persistentStore.replaceAll('ebooks', (persistentStore.getAll('ebooks') || []).filter((b) => b.id !== body.id));
    return res.json({ success: true });
  }

  if (req.method === 'POST' && action === 'admin-upload-file') {
    const { uploadType = 'private_pdf', ebookId = '', fileName = 'ebook.pdf', base64, fileData } = body;
    const rawStr = base64 || fileData || '';
    const match = rawStr.match(/^data:([^;]+);base64,(.*)$/s);
    const buf = Buffer.from(match ? match[2] : rawStr, 'base64');
    if (!buf.length) return res.status(400).json({ success: false, error: 'Empty file payload' });
    if (uploadType === 'private_pdf') {
      const safeStored = `ebk_${ebookId || 'new'}_${Date.now()}.pdf`;
      const backupName = `backup_${safeStored}`;
      fs.writeFileSync(path.join(PRIVATE_PDF_DIR, safeStored), buf);
      fs.writeFileSync(path.join(BACKUP_PDF_DIR, backupName), buf);
      const meta = { fileId: `file_${Date.now()}`, storedName: safeStored, backupName, originalName: fileName, fileSize: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), uploadedAt: new Date().toISOString() };
      if (ebookId) {
        const books = persistentStore.getAll('ebooks') || [];
        const i = books.findIndex((b) => b.id === ebookId);
        if (i >= 0) { books[i] = { ...books[i], privateFileMeta: meta, updatedAt: new Date().toISOString() }; persistentStore.replaceAll('ebooks', books); }
      }
      return res.json({ success: true, uploadType, privateFileMeta: meta });
    }
    const sub = uploadType === 'cover' ? 'ebooks_covers' : 'ebooks_previews';
    const ext = path.extname(fileName).replace('.', '') || (uploadType === 'cover' ? 'png' : 'pdf');
    const pubName = `${sub}_${Date.now()}.${ext}`;
    for (const root of [path.join(ROOT_DIR, 'public', 'uploads', sub), path.join(ROOT_DIR, 'uploads', sub), path.join(ROOT_DIR, 'dist', 'uploads', sub)]) {
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(path.join(root, pubName), buf);
    }
    return res.json({ success: true, uploadType, url: `/uploads/${sub}/${pubName}` });
  }

  if (req.method === 'POST' && action === 'admin-restore-backup') {
    const book = (persistentStore.getAll('ebooks') || []).find((b) => b.id === body.ebookId);
    if (!book) return res.status(404).json({ success: false, error: 'Book not found' });
    const file = ensurePrivatePdfAvailable(book);
    return file ? res.json({ success: true, message: 'Restored from backup.' }) : res.status(404).json({ success: false, error: 'No backup found.' });
  }

  if (req.method === 'POST' && action === 'admin-save-category') {
    const cats = persistentStore.getAll('ebook_categories') || [];
    const id = body.id || `ebk_cat_${Date.now()}`;
    const slug = body.slug || String(body.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const i = cats.findIndex((c) => c.id === id);
    const saved = { ...(i >= 0 ? cats[i] : { isActive: true, displayOrder: cats.length + 1 }), ...body, id, slug };
    if (i >= 0) cats[i] = saved; else cats.push(saved);
    persistentStore.replaceAll('ebook_categories', cats);
    return res.json({ success: true, category: saved });
  }

  if (req.method === 'POST' && action === 'admin-delete-category') {
    persistentStore.replaceAll('ebook_categories', (persistentStore.getAll('ebook_categories') || []).filter((c) => c.id !== body.id));
    return res.json({ success: true });
  }

  if (req.method === 'POST' && action === 'admin-save-settings') {
    const merged = { ...getSettings(), ...body, updatedAt: new Date().toISOString() };
    persistentStore.replaceAll('ebook_settings', merged);
    return res.json({ success: true, settings: merged });
  }

  if (req.method === 'POST' && action === 'admin-refund-order') {
    const { orderId, reason = 'Refund Processed by Admin' } = body;
    const resRef = await withLock(() => {
      const orders = persistentStore.getAll('ebook_orders') || [];
      const i = orders.findIndex((o) => o.id === orderId);
      if (i === -1) return { success: false, error: 'Order not found' };
      const order = orders[i];
      if (order.paymentStatus !== 'paid') return { success: false, error: 'Only paid orders can be refunded' };
      const refundAmount = Number(body.refundAmount || order.grandTotal);
      const settings = getSettings();
      const counters = persistentStore.getAll('ebook_counters') || { invoiceSeq: 0, creditNoteSeq: 0 };
      const cnSeq = Number(counters.creditNoteSeq || 0) + 1;
      persistentStore.replaceAll('ebook_counters', { ...counters, creditNoteSeq: cnSeq });
      const creditNoteNumber = `${settings.creditNotePrefix || 'CN/EBK/2026-27'}/${String(cnSeq).padStart(4, '0')}`;
      const nowIso = new Date().toISOString();

      const invoices = persistentStore.getAll('ebook_invoices') || [];
      const invIdx = invoices.findIndex((inv) => inv.id === order.invoiceId);
      if (invIdx >= 0) {
        invoices[invIdx] = { ...invoices[invIdx], status: 'credited', creditNoteNumber, refundAmount, refundReason: reason, creditedAt: nowIso };
        persistentStore.replaceAll('ebook_invoices', invoices);
      }
      const perms = (persistentStore.getAll('ebook_download_permissions') || []).map((p) => (p.orderId === order.id ? { ...p, status: 'revoked', revokedAt: nowIso } : p));
      persistentStore.replaceAll('ebook_download_permissions', perms);
      orders[i] = { ...order, paymentStatus: 'refunded', orderStatus: 'refunded', creditNoteNumber, refundAmount, refundReason: reason, refundedAt: nowIso, updatedAt: nowIso };
      persistentStore.replaceAll('ebook_orders', orders);
      return { success: true, order: orders[i], invoice: invIdx >= 0 ? invoices[invIdx] : null, creditNoteNumber };
    });
    return res.status(resRef.success ? 200 : 400).json(resRef);
  }

  if (req.method === 'POST' && action === 'admin-moderate-review') {
    const { reviewId, status = 'approved' } = body;
    let reviews = persistentStore.getAll('ebook_reviews') || [];
    const target = reviews.find((r) => r.id === reviewId);
    if (status === 'delete') reviews = reviews.filter((r) => r.id !== reviewId);
    else reviews = reviews.map((r) => (r.id === reviewId ? { ...r, status } : r));
    persistentStore.replaceAll('ebook_reviews', reviews);
    if (target?.ebookId) {
      const books = persistentStore.getAll('ebooks') || [];
      const bIdx = books.findIndex((b) => b.id === target.ebookId);
      const app = reviews.filter((r) => r.ebookId === target.ebookId && r.status === 'approved');
      if (bIdx >= 0 && app.length > 0) {
        books[bIdx] = { ...books[bIdx], reviewCount: app.length, rating: Number((app.reduce((s, r) => s + r.rating, 0) / app.length).toFixed(1)) };
        persistentStore.replaceAll('ebooks', books);
      }
    }
    return res.json({ success: true });
  }

  return res.status(400).json({ success: false, error: 'Unsupported action' });
};

ebookRouter.all('/', handleAction);
ebookRouter.all('/:action', handleAction);
