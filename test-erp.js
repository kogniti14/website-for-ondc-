/**
 * KOGNITI MINDS PRIVATE LIMITED — MULTI-TENANT ERP & OFFLINE STORE TEST SUITE
 *
 * Tests all critical security, isolation, transactional, GST, RBAC, and 5-user limits
 * against the real erpRouter + erpStore backend on an ephemeral port.
 */

import fs from 'fs';
import path from 'path';
import http from 'http';
import express from 'express';
import cors from 'cors';
import erpRouter from './server/routes/erpRouter.js';

const ROOT_DIR = process.cwd();
const ERP_DATA_DIR = path.join(ROOT_DIR, 'data', 'storage', 'erp');
const BACKUP_DIR = path.join(ROOT_DIR, 'data', 'storage', `.erp_test_backup_${Date.now()}`);

let passed = 0;
let total = 0;

function assert(cond, msg) {
  total++;
  if (cond) {
    console.log(`  ✓ PASS: ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    throw new Error(`Assertion failed: ${msg}`);
  }
}

async function reqJson(baseUrl, pathAndQuery, { method = 'GET', headers = {}, body = null } = {}) {
  const res = await fetch(`${baseUrl}${pathAndQuery}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, headers: res.headers, json, text };
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

async function runSuite() {
  console.log('================================================================================');
  console.log('  KOGNITI MINDS — MULTI-TENANT OFFLINE STORE & BUSINESS ERP TEST SUITE');
  console.log('================================================================================\n');

  const hadExistingErpDir = fs.existsSync(ERP_DATA_DIR);
  if (hadExistingErpDir) {
    copyDirSync(ERP_DATA_DIR, BACKUP_DIR);
  }

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/erp', erpRouter);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(3098, resolve));
  const baseUrl = 'http://localhost:3098/api/erp';

  const ownerAHeaders = {
    'X-Erp-User-Email': 'owner.a@teststore.in',
    'X-Erp-User-Id': 'usr_owner_a',
  };
  const ownerBHeaders = {
    'X-Erp-User-Email': 'owner.b@teststore.in',
    'X-Erp-User-Id': 'usr_owner_b',
  };
  const adminHeaders = {
    Authorization: 'Bearer super_admin_session',
    'X-Admin-Role': 'super_admin',
    'X-Erp-User-Email': 'admin@kognitiminds.com',
    'X-Erp-User-Id': 'adm_super_01',
  };

  try {
    // 1. Roles & Plans
    console.log('--- 1. Platform Roles & Subscription Plans ---');
    const rolesRes = await reqJson(baseUrl, '/roles');
    assert(rolesRes.status === 200 && rolesRes.json?.success, 'GET /roles returns HTTP 200');
    assert(Boolean(rolesRes.json?.roles?.owner && rolesRes.json?.roles?.sales_executive), 'Standard ERP role presets present');

    const plansRes = await reqJson(baseUrl, '/plans');
    assert(plansRes.status === 200 && Array.isArray(plansRes.json?.plans) && plansRes.json.plans.length >= 4, 'GET /plans returns Free/Basic/Pro/Enterprise plans');

    // 2. Unauthenticated rejection
    console.log('\n--- 2. Store Registration & Admin Approval Workflow ---');
    const unauthApply = await reqJson(baseUrl, '/stores/apply', { method: 'POST', body: { business_name: 'Unauth' } });
    assert(unauthApply.status === 401, 'Unauthenticated POST /stores/apply rejected with HTTP 401');

    const samplePdfB64 = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n%Sample GST Certificate\n%%EOF').toString('base64');

    const applyARes = await reqJson(baseUrl, '/stores/apply', {
      method: 'POST',
      headers: ownerAHeaders,
      body: {
        business_name: 'Apex Traders Lucknow',
        owner_name: 'Rohan Sharma',
        owner_email: 'owner.a@teststore.in',
        mobile: '9876543210',
        address: '12 Hazratganj Market',
        state: 'Uttar Pradesh',
        district: 'Lucknow',
        city: 'Lucknow',
        pincode: '226001',
        business_category: 'Electronics & Appliances',
        business_type: 'Retail',
        gstin: '09AABCU9603R1ZM',
        pan: 'AABCU9603R',
        documents: [
          {
            doc_type: 'gst_certificate',
            label: 'GST Registration Certificate',
            original_filename: 'gst-cert.pdf',
            mime_type: 'application/pdf',
            base64: samplePdfB64,
          },
        ],
      },
    });
    assert(applyARes.status === 201 && applyARes.json?.store?.status === 'pending', 'Store A applied cleanly with Pending status');
    const storeA = applyARes.json.store;
    const storeADocId = applyARes.json.application?.document_ids?.[0];
    assert(Boolean(storeADocId), 'Private KYC document uploaded and tracked');

    // Unapproved store must be blocked from ERP modules
    const unapprovedInv = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    assert(unapprovedInv.status === 403, 'Pending Store A blocked (HTTP 403) from accessing invoices before Admin approval');

    // Apply Store B, Reject then Resubmit, then Approve both
    const applyBRes = await reqJson(baseUrl, '/stores/apply', {
      method: 'POST',
      headers: ownerBHeaders,
      body: {
        business_name: 'Bharat Wholesale Depot',
        owner_name: 'Vikram Patel',
        owner_email: 'owner.b@teststore.in',
        mobile: '9811122233',
        address: 'Plot 88 Ring Road',
        state: 'Gujarat',
        district: 'Ahmedabad',
        city: 'Ahmedabad',
        pincode: '380001',
        business_category: 'Stationery, Paper & Office Supplies',
        business_type: 'Wholesale',
      },
    });
    assert(applyBRes.status === 201, 'Store B created');
    const storeB = applyBRes.json.store;

    const rejectB = await reqJson(baseUrl, '/admin/applications/decision', {
      method: 'POST',
      headers: adminHeaders,
      body: { store_id: storeB.store_id, decision: 'rejected', reason: 'Unclear address proof' },
    });
    assert(rejectB.status === 200 && rejectB.json?.store?.status === 'rejected', 'Admin rejected Store B with reason');

    const resubB = await reqJson(baseUrl, '/stores/resubmit', {
      method: 'POST',
      headers: ownerBHeaders,
      body: { store_id: storeB.store_id, address: 'Plot 88 Ring Road, Verified Complex', gstin: '24AABCB1234F1Z5' },
    });
    assert(resubB.status === 200 && resubB.json?.store?.status === 'pending', 'Rejected Store B successfully resubmitted for review');

    const approveA = await reqJson(baseUrl, '/admin/applications/decision', {
      method: 'POST',
      headers: adminHeaders,
      body: { store_id: storeA.store_id, decision: 'approved', reason: 'KYC Verified' },
    });
    const approveB = await reqJson(baseUrl, '/admin/applications/decision', {
      method: 'POST',
      headers: adminHeaders,
      body: { store_id: storeB.store_id, decision: 'approved', reason: 'Verified after resubmission' },
    });
    assert(approveA.status === 200 && approveA.json?.store?.status === 'approved', 'Super Admin approved Store A');
    assert(approveB.status === 200 && approveB.json?.store?.status === 'approved', 'Super Admin approved Store B');

    // 3. Multi-Tenant Strict Isolation
    console.log('\n--- 3. Strict Multi-Tenant Data & Document Isolation ---');
    const ownerADocAccess = await reqJson(baseUrl, `/document?storeId=${storeA.store_id}&docId=${storeADocId}`, { headers: ownerAHeaders });
    assert(ownerADocAccess.status === 200 && ownerADocAccess.text.startsWith('%PDF-1.4'), 'Store A Owner accesses own private KYC PDF');

    const crossDocAccess = await reqJson(baseUrl, `/document?storeId=${storeA.store_id}&docId=${storeADocId}`, { headers: ownerBHeaders });
    assert(crossDocAccess.status === 403, 'Store B Owner blocked (HTTP 403) from reading Store A KYC document');

    const crossCustomerAccess = await reqJson(baseUrl, `/customers?storeId=${storeA.store_id}`, { headers: ownerBHeaders });
    assert(crossCustomerAccess.status === 403, 'Store B Owner blocked (HTTP 403) from reading Store A customers');

    // 4. Customers, Inventory & Atomic Invoicing
    console.log('\n--- 4. Customers, Inventory & Atomic GST Invoicing ---');
    const custIntraRes = await reqJson(baseUrl, `/customers?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { name: 'Verma Enterprises', mobile: '9900112233', state: 'Uttar Pradesh', billing_address: 'Gomti Nagar, Lucknow', gstin: '09AAACV1111A1Z1' },
    });
    const custInterRes = await reqJson(baseUrl, `/customers?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { name: 'Mumbai Digital Hub', mobile: '9900114455', state: 'Maharashtra', billing_address: 'Andheri East, Mumbai', gstin: '27AAACM2222B1Z2' },
    });
    assert(custIntraRes.status === 201 && custInterRes.status === 201, 'Intrastate (UP-09) & Interstate (MH-27) customers created');
    const custIntra = custIntraRes.json.customer;
    const custInter = custInterRes.json.customer;

    const prodRes = await reqJson(baseUrl, `/inventory?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { name: 'Laser Printer Pro', sku: 'LPP-100', hsn_sac: '8443', gst_rate: 18, purchase_price: 8000, selling_price: 10000, opening_stock: 20, min_stock_alert: 5 },
    });
    assert(prodRes.status === 201 && prodRes.json?.product?.current_stock === 20, 'Product created with opening stock 20');
    const product = prodRes.json.product;

    // Intrastate invoice (5 units) -> CGST + SGST, stock 20 -> 15
    const inv1Res = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { customer_id: custIntra.id, invoice_type: 'tax', items: [{ product_id: product.id, quantity: 5, unit_price: 10000 }] },
    });
    assert(inv1Res.status === 201, 'Intrastate Tax Invoice INV-0001 created');
    const inv1 = inv1Res.json.invoice;
    assert(inv1.tax_mode === 'cgst_sgst' && inv1.cgst_total === 4500 && inv1.sgst_total === 4500 && inv1.igst_total === 0 && inv1.grand_total === 59000, 'Server computed 9% CGST + 9% SGST accurately (₹59,000 total)');

    // Check stock dropped atomically to 15
    let invListAfter1 = await reqJson(baseUrl, `/inventory?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    assert(invListAfter1.json.products.find((p) => p.id === product.id).current_stock === 15, 'Stock deducted atomically from 20 to 15');

    // Oversell attempt -> must fail atomically with 400 and preserve stock=15
    const oversellRes = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { customer_id: custIntra.id, invoice_type: 'tax', items: [{ product_id: product.id, quantity: 50 }] },
    });
    assert(oversellRes.status === 400, 'Insufficient-stock invoice rejected with HTTP 400');
    let invListAfterFail = await reqJson(baseUrl, `/inventory?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    assert(invListAfterFail.json.products.find((p) => p.id === product.id).current_stock === 15, 'Failed invoice transaction left stock unchanged at 15');

    // Interstate invoice (2 units) -> IGST 18%, stock 15 -> 13
    const inv2Res = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: { ...ownerAHeaders, 'X-Store-Id': storeA.store_id },
      body: { customer_id: custInter.id, invoice_type: 'tax', items: [{ product_id: product.id, quantity: 2, unit_price: 10000 }] },
    });
    const inv2 = inv2Res.json.invoice;
    assert(inv2Res.status === 201 && inv2.tax_mode === 'igst' && inv2.igst_total === 3600 && inv2.cgst_total === 0, 'Interstate invoice calculated 18% IGST accurately');

    // 5. Quote & Delivery Challan Conversion, Payment Allocation, Credit Note
    console.log('\n--- 5. Quotes, Challans, Payments, Credit Notes & Exports ---');
    const qRes = await reqJson(baseUrl, `/quotes?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { customer_id: custIntra.id, items: [{ product_id: product.id, quantity: 2, unit_price: 10000 }] },
    });
    assert(qRes.status === 201, 'Quotation created');
    const qConvRes = await reqJson(baseUrl, `/quotes?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { action: 'convert', quote_id: qRes.json.quote.id },
    });
    assert(qConvRes.status === 200 && qConvRes.json?.invoice?.invoice_number?.endsWith('-0003'), `Quote converted to sequential ${qConvRes.json?.invoice?.invoice_number}`);

    const dcRes = await reqJson(baseUrl, `/delivery-challans?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { customer_id: custIntra.id, transport_name: 'FastCargo', items: [{ product_id: product.id, quantity: 1 }] },
    });
    assert(dcRes.status === 201, 'Delivery Challan created');
    const dcConvRes = await reqJson(baseUrl, `/delivery-challans?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { action: 'convert', challan_id: dcRes.json.challan.id },
    });
    assert(dcConvRes.status === 200 && dcConvRes.json?.invoice?.invoice_number?.endsWith('-0004'), `Delivery Challan converted to ${dcConvRes.json?.invoice?.invoice_number} (stock now 10)`);

    // Partial payment on INV-0001
    const payRes = await reqJson(baseUrl, `/payments?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { customer_id: custIntra.id, amount_received: 20000, payment_mode: 'upi', allocations: [{ invoice_id: inv1.id, allocated_amount: 20000 }] },
    });
    assert(payRes.status === 201, 'Payment receipt recorded against INV-0001');
    const invsCheck = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    const updatedInv1 = invsCheck.json.invoices.find((i) => i.id === inv1.id);
    assert(updatedInv1.amount_paid === 20000 && updatedInv1.balance_due === 39000 && updatedInv1.payment_status === 'partial', 'INV-0001 marked partial with ₹39,000 balance due');

    // Credit Note restoring 1 unit on INV-0002 (stock 10 -> 11)
    const cnRes = await reqJson(baseUrl, `/credit-notes?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { invoice_id: inv2.id, restore_stock: true, reason_type: 'sales_return', items: [{ product_id: product.id, quantity: 1, unit_price: 10000 }] },
    });
    assert(cnRes.status === 201, 'Credit Note issued against INV-0002');
    const invAfterCn = await reqJson(baseUrl, `/inventory?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    assert(invAfterCn.json.products.find((p) => p.id === product.id).current_stock === 11, 'Credit Note restored 1 unit back to stock (10 -> 11)');

    // PDF + GST Filing Export
    const pdfRes = await reqJson(baseUrl, `/pdf?storeId=${storeA.store_id}&type=invoice&id=${inv1.id}`, { headers: ownerAHeaders });
    assert(pdfRes.status === 200 && pdfRes.text.startsWith('%PDF-1.4'), 'Server-generated Invoice PDF binary verified');

    const gstRes = await reqJson(baseUrl, `/gst-filing?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    assert(gstRes.status === 200 && gstRes.json?.disclaimer?.includes('Filing-ready'), 'GST Filing Prep returns GSTR-1/3B summary with compliance disclaimer');
    const gstCsvRes = await reqJson(baseUrl, `/gst-filing/export?storeId=${storeA.store_id}&format=csv`, { headers: ownerAHeaders });
    assert(gstCsvRes.status === 200 && gstCsvRes.text.includes('INV-'), 'GST Sales Register CSV export verified');

    // 6. Five-User Team Limit & RBAC Enforcement
    console.log('\n--- 6. Backend 5-User Team Limit & Role-Based Permissions ---');
    let firstSalesEmail = '';
    let fifthMemberId = '';
    for (let i = 1; i <= 5; i++) {
      const mEmail = `staff${i}@teststore.in`;
      if (i === 1) firstSalesEmail = mEmail;
      const invMem = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
        method: 'POST',
        headers: ownerAHeaders,
        body: { full_name: `Staff ${i}`, email: mEmail, role_key: i === 1 ? 'sales_executive' : 'accountant' },
      });
      assert(invMem.status === 201, `Invited Team Member ${i}/5 (${mEmail})`);
      if (i === 5) fifthMemberId = invMem.json.member.id;
    }

    // 6th Additional Team Member MUST BE REJECTED by Backend (403)
    const sixthMem = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { full_name: 'Staff 6 Overflow', email: 'staff6@teststore.in', role_key: 'sales_executive' },
    });
    assert(sixthMem.status === 403, 'Backend rejected 6th additional team member with HTTP 403 (1 Owner + max 5 staff enforced)');

    // RBAC check: Sales Executive can view invoices (200) but cannot invite team members or edit settings (403)
    const salesHeaders = { 'X-Erp-User-Email': firstSalesEmail, 'X-Erp-User-Id': 'usr_staff1' };
    const salesViewInv = await reqJson(baseUrl, `/invoices?storeId=${storeA.store_id}`, { headers: salesHeaders });
    const salesInviteBlock = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: salesHeaders,
      body: { full_name: 'Unauthorized', email: 'unauth@teststore.in', role_key: 'accountant' },
    });
    const salesSettingsBlock = await reqJson(baseUrl, `/settings?storeId=${storeA.store_id}`, {
      method: 'PUT',
      headers: salesHeaders,
      body: { invoice_prefix: 'HACK-' },
    });
    assert(salesViewInv.status === 200, 'Sales Executive allowed to read Store A invoices');
    assert(salesInviteBlock.status === 403 && salesSettingsBlock.status === 403, 'Sales Executive blocked (HTTP 403) from Team invite and Store Settings edit');

    // Deactivate 5th member and verify replacement slot opens up
    const deact5 = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
      method: 'PUT',
      headers: ownerAHeaders,
      body: { id: fifthMemberId, status: 'deactivated' },
    });
    assert(deact5.status === 200, 'Owner deactivated Member 5');
    const replacementMem = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { full_name: 'Replacement Staff 5', email: 'staff6@teststore.in', role_key: 'inventory_manager' },
    });
    assert(replacementMem.status === 201, 'Replacement team member invited into freed 5th slot');

    // 7. Super Admin Audited Store Analytics
    console.log('\n--- 7. Super Admin Audited Store Analytics & Governance ---');
    const admAnalytics = await reqJson(baseUrl, `/admin/store-analytics?storeId=${storeA.store_id}`, { headers: adminHeaders });
    assert(admAnalytics.status === 200 && admAnalytics.json?.analytics?.invoiceCount === 4, 'Super Admin retrieved audited read-only analytics (4 invoices verified)');

    // 8. Isolated Store Owner & Staff Authentication
    console.log('\n--- 8. Isolated Store Admin / Owner & Staff Authentication ---');
    const regOwnerRes = await reqJson(baseUrl, '/auth/owner-register', {
      method: 'POST',
      body: {
        full_name: 'Isolated Owner',
        email: 'isolated.owner@teststore.in',
        mobile: '9876543210',
        password: 'StorePass@123',
      },
    });
    assert(regOwnerRes.status === 201 && regOwnerRes.json?.erpSession?.accountType === 'owner', 'Store Owner registered into isolated ERP registry');

    const badOwnerLogin = await reqJson(baseUrl, '/auth/owner-login', {
      method: 'POST',
      body: { email: 'isolated.owner@teststore.in', password: 'WrongPassword' },
    });
    assert(badOwnerLogin.status === 401, 'Invalid Store Owner password rejected (HTTP 401)');

    const okOwnerLogin = await reqJson(baseUrl, '/auth/owner-login', {
      method: 'POST',
      body: { email: 'isolated.owner@teststore.in', password: 'StorePass@123' },
    });
    assert(okOwnerLogin.status === 200 && okOwnerLogin.json?.erpSession?.token?.startsWith('erp_tok_'), 'Store Owner login succeeded with isolated session token');

    // Set Staff Password for staff1@teststore.in and test Staff Login
    const teamList = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, { headers: ownerAHeaders });
    const staff1Rec = (teamList.json?.members || []).find((m) => m.email === firstSalesEmail);
    assert(staff1Rec && staff1Rec.password_hash === undefined, 'password_hash stripped from GET /team responses');

    const setStaffPwd = await reqJson(baseUrl, `/team?storeId=${storeA.store_id}`, {
      method: 'PUT',
      headers: ownerAHeaders,
      body: { id: staff1Rec.id, staff_password: 'StaffLogin@99' },
    });
    assert(setStaffPwd.status === 200 && setStaffPwd.json?.member?.hasPassword === true, 'Store Owner assigned dedicated Staff Login password');

    const missingStoreCode = await reqJson(baseUrl, '/auth/staff-login', {
      method: 'POST',
      body: { identifier: firstSalesEmail, password: 'StaffLogin@99' },
    });
    assert(missingStoreCode.status === 400, 'Staff Login without compulsory Store Code rejected (HTTP 400)');

    const badStaffLogin = await reqJson(baseUrl, '/auth/staff-login', {
      method: 'POST',
      body: { store_code: storeA.store_code, identifier: firstSalesEmail, password: 'WrongStaffPassword' },
    });
    assert(badStaffLogin.status === 401, 'Wrong Staff Login password rejected (HTTP 401)');

    const okStaffLogin = await reqJson(baseUrl, '/auth/staff-login', {
      method: 'POST',
      body: { store_code: storeA.store_code, identifier: firstSalesEmail, password: 'StaffLogin@99' },
    });
    assert(
      okStaffLogin.status === 200 &&
        okStaffLogin.json?.erpSession?.accountType === 'staff' &&
        okStaffLogin.json?.erpSession?.storeId === storeA.store_id,
      'Dedicated Staff Login verified against Store Code & isolated staff session returned'
    );

    // First-time Staff Activate for replacementMem (invited without password)
    const staffActRes = await reqJson(baseUrl, '/auth/staff-activate', {
      method: 'POST',
      body: { store_code: storeA.store_code, identifier: 'staff6@teststore.in', new_password: 'NewStaffPass@88' },
    });
    assert(
      staffActRes.status === 200 && staffActRes.json?.erpSession?.accountType === 'staff',
      'First-time Staff password activation succeeded and issued isolated staff session'
    );

    // 9. Expense Payable Settlement & Quote/Challan Workflows
    console.log('\n--- 9. Expense Payable Settlement & Quote/Challan Status Workflows ---');
    const expPost = await reqJson(baseUrl, `/expenses?storeId=${storeA.store_id}`, {
      method: 'POST',
      headers: ownerAHeaders,
      body: { category: 'Logistics & Freight', vendor_name: 'FastCargo Ltd', taxable_amount: 1000, gst_rate: 18, status: 'payable' },
    });
    assert(expPost.status === 201 && expPost.json?.expense?.status === 'payable', 'Payable vendor expense created cleanly');
    const expPut = await reqJson(baseUrl, `/expenses?storeId=${storeA.store_id}`, {
      method: 'PUT',
      headers: ownerAHeaders,
      body: { id: expPost.json.expense.id, status: 'paid', payment_mode: 'UPI', reference_number: 'UTR-EXP-01' },
    });
    assert(expPut.status === 200 && expPut.json?.expense?.status === 'paid', 'Payable expense marked Paid via PUT /expenses');

    console.log('\n================================================================================');
    console.log(`  ALL ERP & MULTI-TENANT SECURITY TESTS PASSED: ${passed}/${total} (100% SUCCESS)`);
    console.log('================================================================================');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(ERP_DATA_DIR, { recursive: true, force: true });
    if (hadExistingErpDir) {
      copyDirSync(BACKUP_DIR, ERP_DATA_DIR);
      fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
    }
  }
}

runSuite().catch((err) => {
  console.error('\nTEST SUITE FAILED:', err);
  process.exit(1);
});
