/**
 * KOGNITI MINDS PRIVATE LIMITED - Node.js Express GSTIN Verification Router
 * Mirrors public/api/gstin-verify.php for local dev & E2E tests.
 */

import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORAGE_DIR = path.join(path.resolve(__dirname, '../..'), 'data', 'storage');

export const gstinVerifyRouter = express.Router();

const GST_STATES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
  '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana',
  '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram',
  '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam',
  '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '25': 'Daman & Diu', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-division)', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};

const ENTITY_MAP = {
  P: 'Sole Proprietorship / Individual',
  C: 'Private / Public Limited Company',
  F: 'Partnership Firm / LLP',
  H: 'Hindu Undivided Family (HUF)',
  T: 'Trust',
  A: 'Association of Persons (AOP)',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  G: 'Government Department / PSU',
  J: 'Artificial Juridical Person',
};

export function verifyGstinChecksum(gstin) {
  const charset = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const cp = charset.indexOf(gstin[i]);
    if (cp < 0) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const prod = cp * factor;
    sum += Math.floor(prod / 36) + (prod % 36);
  }
  const checkIdx = (36 - (sum % 36)) % 36;
  return gstin[14] === charset[checkIdx];
}

export async function verifyGstinDetailed(rawGstin) {
  const gstin = String(rawGstin || '').replace(/\s+/g, '').toUpperCase();
  if (!gstin) {
    return { success: false, valid: false, error: 'Please enter a 15-character GSTIN number.' };
  }
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) {
    return {
      success: true,
      valid: false,
      gstin,
      error: 'Invalid GSTIN format. Must be 15 characters (e.g. 09AALCK4750F1ZC).',
    };
  }
  const stateCode = gstin.slice(0, 2);
  if (!GST_STATES[stateCode]) {
    return { success: true, valid: false, gstin, error: `Invalid GST State Code (${stateCode}).` };
  }
  const checksumValid = verifyGstinChecksum(gstin);
  const pan = gstin.slice(2, 12);
  const constitution = ENTITY_MAP[pan[3]] || 'Registered Business Entity';
  const taxTreatmentVsKogniti =
    stateCode === '09' ? 'Intra-State Supply (CGST 9% + SGST 9%)' : 'Inter-State Supply (IGST 18%)';

  if (!checksumValid) {
    return {
      success: true,
      valid: false,
      gstin,
      stateCode,
      stateName: GST_STATES[stateCode],
      pan,
      constitution,
      checksumValid: false,
      error: 'GSTIN check digit (15th character) failed GSTN Mod-36 checksum validation.',
    };
  }

  const baseInfo = {
    success: true,
    valid: true,
    checksumValid: true,
    gstin,
    stateCode,
    stateName: GST_STATES[stateCode],
    pan,
    constitution,
    entitySerial: gstin[12],
    taxTreatmentVsKogniti,
    itcEligible: true,
    source: 'gstn_structural_verified',
    sourceLabel: 'GSTN Structural & Mod-36 Checksum Verified',
    legalName: '',
    tradeName: '',
    authorisedSignatory: '',
    status: 'Format & Checksum Validated',
    taxpayerType: 'Regular / Registered Entity',
    registrationDate: '',
    cancellationDate: '',
    centerJurisdiction: '',
    stateJurisdiction: '',
    address: '',
    cin: '',
    businessNature: [],
    verifiedOrdersCount: 0,
  };

  if (gstin === '09AALCK4750F1ZC') {
    return {
      ...baseInfo,
      legalName: 'KOGNITI MINDS PRIVATE LIMITED',
      tradeName: 'Kogniti Minds Private Limited',
      authorisedSignatory: 'Board of Directors / Authorized Signatory (Kogniti Minds Pvt. Ltd.)',
      status: 'Active',
      taxpayerType: 'Regular',
      constitution: 'Private Limited Company',
      cin: 'U46496UP2024PTC213997',
      registrationDate: '2024-12-18',
      centerJurisdiction: 'CGST Commissionerate, Noida (UP)',
      stateJurisdiction: 'Uttar Pradesh Commercial Tax — Gautam Buddha Nagar',
      address: 'Panchsheel Green 2, Greater Noida West, Sector 16B, Gautam Buddha Nagar, Uttar Pradesh - 201306, India',
      businessNature: ['Manufacturer', 'Wholesale Business', 'Retail / E-Commerce'],
      source: 'kogniti_official_master',
      sourceLabel: 'Verified Kogniti Minds Official Corporate Registry',
      verifiedKognitiPartner: true,
    };
  }
  if (gstin === '10AALCK4750F1ZT') {
    return {
      ...baseInfo,
      legalName: 'KOGNITI MINDS PRIVATE LIMITED',
      tradeName: 'Kogniti Minds Private Limited (Bihar Branch)',
      authorisedSignatory: 'Board of Directors / Authorized Signatory (Kogniti Minds Pvt. Ltd.)',
      status: 'Active',
      taxpayerType: 'Regular',
      constitution: 'Private Limited Company',
      cin: 'U46496UP2024PTC213997',
      centerJurisdiction: 'CGST Commissionerate, Patna (Bihar)',
      stateJurisdiction: 'Bihar Commercial Tax — Bhojpur Circle',
      address: '4th Floor, VBSS New Building, Bihiya Chaurasta, Bhojpur, Bihar - 802154, India',
      businessNature: ['Wholesale Business', 'Distribution'],
      source: 'kogniti_official_master',
      sourceLabel: 'Verified Kogniti Minds Official Corporate Registry',
      verifiedKognitiPartner: true,
    };
  }

  try {
    const fp = path.join(STORAGE_DIR, 'b2b_businesses.json');
    if (fs.existsSync(fp)) {
      const list = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (Array.isArray(list)) {
        const match = list.find((b) => String(b?.gstin || '').trim().toUpperCase() === gstin);
        if (match) {
          const a = match.shippingAddress || match.billingAddress || {};
          const address = [a.street, a.city, a.state, a.pincode].filter(Boolean).join(', ');
          return {
            ...baseInfo,
            legalName: match.companyName || 'Verified Registered Business',
            tradeName: match.tradeName || match.companyName || '',
            authorisedSignatory: match.contactPerson || match.ownerName || 'Registered Business Contact',
            status: 'Active (Verified B2B Entity)',
            taxpayerType: 'Regular B2B Registered',
            address,
            verifiedKognitiPartner: true,
            source: 'kogniti_b2b_registry',
            sourceLabel: 'Verified in Kogniti Minds B2B Registry',
          };
        }
      }
    }
  } catch {}

  return baseInfo;
}

gstinVerifyRouter.get('/', async (req, res) => {
  const action = String(req.query.action || 'verify').toLowerCase();
  if (action === 'settings') {
    const roleHdr = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
    if (roleHdr !== 'super_admin' && roleHdr !== 'admin') return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({ success: true, gspConfigured: Boolean(process.env.APISETU_API_KEY || process.env.GSTIN_CHECK_API_KEY || process.env.APPYFLOW_GST_KEY) });
  }
  const gstin = String(req.query.gstin || '');
  return res.json(await verifyGstinDetailed(gstin));
});

gstinVerifyRouter.post('/', async (req, res) => {
  const action = String(req.query.action || 'verify').toLowerCase();
  if (action === 'save_settings') {
    const roleHdr = String(req.headers['x-admin-role'] || req.query.admin_role || '').toLowerCase();
    if (roleHdr !== 'super_admin' && roleHdr !== 'admin') return res.status(401).json({ success: false, error: 'Unauthorized' });
    return res.json({ success: true, gspConfigured: Boolean(req.body?.apisetuApiKey || req.body?.gstinCheckApiKey || req.body?.appyflowKey) });
  }
  const gstin = String(req.body?.gstin || req.query.gstin || '');
  return res.json(await verifyGstinDetailed(gstin));
});
