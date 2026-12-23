/**
 * KOGNITI MINDS PRIVATE LIMITED — KOGNITI AI Support & Ticket Automation E2E Test Suite
 * Tests all 13+ scenarios against the real Express backend routers & persistent storage.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { aiSupportRouter } from './server/routes/aiSupportRouter.js';
import { supportTicketRouter } from './server/routes/supportTicketRouter.js';
import { persistentStore } from './server/storage/persistentStore.js';

let passed = 0;
let total = 0;

function assert(cond, label) {
  total++;
  if (!cond) {
    console.error(`  ✗ FAIL: ${label}`);
    process.exitCode = 1;
    throw new Error(`Assertion failed: ${label}`);
  }
  passed++;
  console.log(`  ✓ PASS: ${label}`);
}

const PORT = 3198;
const BASE = `http://127.0.0.1:${PORT}`;

async function reqJson(urlPath, opts = {}) {
  const res = await fetch(`${BASE}${urlPath}`, opts);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: res.status, body };
}

async function run() {
  console.log('================================================================================');
  console.log('  KOGNITI AI SUPPORT & TICKET AUTOMATION — END-TO-END TEST SUITE');
  console.log('================================================================================');

  // Seed persistent defaults cleanly
  persistentStore.initializeDefaults();

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/ai-support', aiSupportRouter);
  app.use('/api/ai-support.php', aiSupportRouter);
  app.use('/api/support-tickets', supportTicketRouter);
  app.use('/api/support-tickets.php', supportTicketRouter);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

  const adminHeaders = {
    'Content-Type': 'application/json',
    Authorization: 'Bearer super_admin',
    'X-Admin-Role': 'super_admin',
  };

  try {
    // 1. Public Config & Welcome Message
    console.log('\n--- 1. Configuration & Security Masking ---');
    const cfgRes = await reqJson('/api/ai-support.php?action=config');
    assert(cfgRes.status === 200 && cfgRes.body.success, 'GET /config returns HTTP 200');
    assert(
      cfgRes.body.settings.welcomeMessage.includes('KOGNITI MINDS'),
      'Default welcome message includes KOGNITI MINDS'
    );
    assert(cfgRes.body.settings.geminiApiKey === undefined, 'No secret API key leaked to public config');

    // PII/Password masking test
    const piiChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'I cannot login, my password is SecretPass123 and otp is 482910',
        customer: { id: 'cust_test_01', name: 'Aarav Verma', email: 'aarav@example.com', role: 'b2c' },
      }),
    });
    assert(piiChat.status === 200 && piiChat.body.success, 'Chat handles login query cleanly');
    const userMsgStored = piiChat.body.conversation.messages.find((m) => m.role === 'user');
    assert(!userMsgStored.content.includes('SecretPass123'), 'User password automatically masked before storage');
    assert(!userMsgStored.content.includes('482910'), 'User OTP automatically masked before storage');
    assert(piiChat.body.reply.content.includes('Security Notice'), 'Security warning returned when sensitive credentials sent');

    // 2. AI Resolves Login Problem -> Customer confirms YES
    console.log('\n--- 2. AI Resolves Login Problem + Confirmation ---');
    const yesRes = await reqJson('/api/ai-support.php?action=confirm_resolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: piiChat.body.conversation.conversationId,
        choice: 'yes',
        rating: 5,
        feedback: 'Solved fast!',
      }),
    });
    assert(yesRes.status === 200 && yesRes.body.conversation.resolutionState === 'ai_resolved', 'Login issue marked ai_resolved after YES confirmation');
    assert(yesRes.body.conversation.satisfactionRating === 5, 'Satisfaction rating 5/5 recorded');

    // 3. AI Resolves Product Query from Live Catalog
    console.log('\n--- 3. Live Catalog Product Query ---');
    const prodChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'What is the price of AgroPrint 75 GSM copier paper?',
        customer: { id: 'cust_test_02', name: 'Neha Singh', email: 'neha@example.com', role: 'b2c' },
      }),
    });
    assert(prodChat.status === 200 && prodChat.body.reply.content.includes('AgroPrint'), 'AI fetched AgroPrint pricing from live products database');
    assert(
      prodChat.body.reply.actionsExecuted.some((a) => a.tool === 'live_catalog_search' && a.status === 'verified'),
      'Verified live_catalog_search diagnostic action logged'
    );

    // 4. Customer Rejects AI Solution (NO -> follow-up -> NO -> Auto-Ticket KM-SUP-YYYY-XXXXXX)
    console.log('\n--- 4. AI Rejection -> Follow-Up -> Automatic Escalation Ticket ---');
    const no1 = await reqJson('/api/ai-support.php?action=confirm_resolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: prodChat.body.conversation.conversationId, choice: 'no' }),
    });
    assert(no1.body.conversation.resolutionState === 'needs_followup', 'First NO prompts customer for what is still wrong');

    const noFollow = await reqJson('/api/ai-support.php?action=confirm_resolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: prodChat.body.conversation.conversationId,
        choice: 'no',
        followUpMessage: 'I need a custom 200-ton government tender pallet quote delivery timetable',
      }),
    });
    assert(noFollow.status === 200, 'AI attempted secondary analysis');

    const no2 = await reqJson('/api/ai-support.php?action=confirm_resolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: prodChat.body.conversation.conversationId, choice: 'no' }),
    });
    assert(no2.body.ticket && /^KM-SUP-\d{4}-\d{6}$/.test(no2.body.ticket.ticketNumber), `Auto-generated structured Ticket ID: ${no2.body.ticket?.ticketNumber}`);
    const escalatedTicketNum = no2.body.ticket.ticketNumber;

    // Verify duplicate ticket prevention in same conversation
    const dupEsc = await reqJson('/api/ai-support.php?action=confirm_resolution', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: prodChat.body.conversation.conversationId, choice: 'escalate' }),
    });
    assert(dupEsc.body.ticket.ticketNumber === escalatedTicketNum, 'Duplicate ticket prevented in active conversation');

    // 5. Explicit Human Executive Request + Critical Payment Detection
    console.log('\n--- 5. Human Request & Critical Payment Auto-Escalation ---');
    const critChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'I was charged twice for pay_TEST12345678 and money deducted without order',
        customer: { id: 'cust_test_03', name: 'Rohan Mehta', email: 'rohan@example.com', role: 'b2c' },
      }),
    });
    assert(critChat.body.ticket && critChat.body.ticket.priority === 'critical', 'Payment deducted / duplicate payment auto-flagged as CRITICAL priority');
    assert(critChat.body.ticket.department === 'Payment & Finance Support', 'Routed to Payment & Finance Support department');

    const humanReqChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Please connect me to a human executive right now',
        customer: { id: 'cust_test_04', name: 'Priya Nair', email: 'priya@example.com', role: 'b2b' },
      }),
    });
    assert(humanReqChat.body.ticket && humanReqChat.body.ticket.status === 'escalated', 'Explicit human request immediately created escalated ticket');

    // 6. Attachment Upload & Ownership Security
    console.log('\n--- 6. Secure Attachment Upload & Access Control ---');
    const png1x1 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const upRes = await reqJson('/api/ai-support.php?action=upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'error_screen.png', fileType: 'image/png', base64: png1x1, customerEmail: 'neha@example.com' }),
    });
    assert(upRes.status === 200 && upRes.body.attachment?.url, 'Valid PNG screenshot uploaded securely');

    const unauthAttach = await fetch(`${BASE}${upRes.body.attachment.url}&conversationId=${prodChat.body.conversation.conversationId}&email=intruder@evil.com`);
    assert(unauthAttach.status === 403, 'Unauthorized visitor blocked (HTTP 403) from private attachment');

    const unauthConv = await reqJson(`/api/ai-support.php?action=conversation&conversationId=${prodChat.body.conversation.conversationId}&email=intruder@evil.com`);
    assert(unauthConv.status === 403, 'Unauthorized visitor blocked (HTTP 403) from another customer conversation');

    // 7. Admin Assignment, Executive Reply -> Sync to Live AI Chat, Customer Tracking, Reopen, Low CSAT Auto-Reopen
    console.log('\n--- 7. Admin Handover, Two-Way Reply Sync, Tracking & Satisfaction Auto-Reopen ---');
    const assignRes = await reqJson('/api/support-tickets.php?action=update&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'update',
        ticketNumber: escalatedTicketNum,
        status: 'assigned',
        department: 'B2B Customer Support',
        assignedExecutiveName: 'Aarav Sharma',
        assignedExecutiveEmail: 'support@kognitiminds.com',
        resolutionNote: 'Reviewing your pallet tender quote request.',
      }),
    });
    assert(assignRes.status === 200 && assignRes.body.ticket.assignedExecutiveName === 'Aarav Sharma', 'Ticket assigned to support executive');

    const replyRes = await reqJson('/api/support-tickets.php?action=reply&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        action: 'reply',
        ticketNumber: escalatedTicketNum,
        message: 'We have prepared your custom 200-ton quote schedule.',
        senderName: 'Aarav Sharma',
      }),
    });
    assert(replyRes.status === 200 && replyRes.body.ticket.replies.length === 1, 'Admin reply saved on ticket');

    // Confirm reply synced into live AI conversation
    const convCheck = await reqJson(`/api/ai-support.php?action=conversation&conversationId=${prodChat.body.conversation.conversationId}&email=neha@example.com`);
    assert(
      convCheck.body.conversation.messages.some((m) => m.role === 'human_agent' && m.content.includes('200-ton quote')),
      'Human executive reply synced live into customer AI conversation history'
    );

    // Track ticket
    const trackRes = await reqJson(`/api/support-tickets.php?action=track&ticketNumber=${escalatedTicketNum}`);
    assert(trackRes.status === 200 && trackRes.body.ticket.ticketNumber === escalatedTicketNum, 'Customer tracked ticket status successfully');

    // Mark resolved then submit dissatisfied CSAT -> Auto-reopen & escalate!
    await reqJson('/api/support-tickets.php?action=update&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'update', ticketNumber: escalatedTicketNum, status: 'resolved', resolutionNote: 'Completed' }),
    });

    const lowCsat = await reqJson('/api/ai-support.php?action=submit_feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticketNumber: escalatedTicketNum, rating: 1, satisfied: false, feedback: 'Quote PDF missing pricing breakup' }),
    });
    assert(lowCsat.body.autoReopened === true && lowCsat.body.ticket.status === 'escalated', 'Low CSAT automatically reopened ticket and escalated to senior support');

    // Manual reopen test
    await reqJson('/api/support-tickets.php?action=update&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'update', ticketNumber: escalatedTicketNum, status: 'closed' }),
    });
    const reopenRes = await reqJson('/api/support-tickets.php?action=reopen&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'reopen', ticketNumber: escalatedTicketNum, reason: 'Follow-up check' }),
    });
    assert(reopenRes.status === 200 && reopenRes.body.ticket.status === 'open' && reopenRes.body.ticket.reopenedCount >= 2, 'Resolved/Closed ticket can be reopened cleanly');

    // 8. Self-Learning KB Suggestions + Analytics Verification
    console.log('\n--- 8. Self-Learning KB Approval & Analytics ---');
    const sugRes = await reqJson('/api/ai-support.php?action=suggestions&admin_role=super_admin', { headers: adminHeaders });
    assert(sugRes.status === 200 && sugRes.body.suggestions.length > 0, 'Self-learning queue captured unresolved AI query suggestion');

    const pendingSug = sugRes.body.suggestions.find((s) => s.status === 'pending_review');
    if (pendingSug) {
      const appSug = await reqJson('/api/ai-support.php?action=suggestion_review&admin_role=super_admin', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          action: 'suggestion_review',
          id: pendingSug.id,
          decision: 'approve',
          title: '200-Ton Tender Delivery Timetable',
          content: 'Institutional 200-ton pallet orders ship in staggered weekly rakes.',
          reviewedBy: 'Aarav Sharma',
        }),
      });
      assert(appSug.status === 200 && appSug.body.document?.sourceType === 'learned_solution', 'Admin approval promoted Self-Learning suggestion to Knowledge Base');
    }

    const anaRes = await reqJson('/api/ai-support.php?action=analytics&range=30d&admin_role=super_admin', { headers: adminHeaders });
    assert(anaRes.status === 200 && anaRes.body.analytics.ai.totalConversations >= 3, 'Analytics dashboard tracked conversations & AI resolution rate');

    // 9. 100X Agentic Upgrades: Hinglish/Hindi NLU, Live Bulk GST Quote Card, GSTIN Validator, Sentiment & Sync KB
    console.log('\n--- 9. 100X Agentic Features: Hinglish NLU, Live Bulk Quote Card, GSTIN, Sentiment & KB Sync ---');
    const hinglishChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Bhai mera paisa kat gaya aur double payment ho gaya hai, turant check karo!',
        customer: { id: 'cust_test_05', name: 'Vikram Patel', email: 'vikram@example.com', role: 'b2c' },
      }),
    });
    assert(hinglishChat.status === 200 && hinglishChat.body.reply.detectedLanguage === 'hinglish', 'Detected Hinglish language cleanly');
    assert(hinglishChat.body.ticket?.priority === 'critical', 'Hinglish duplicate payment issue auto-escalated to CRITICAL ticket');

    const quoteChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Calculate bulk price for 50 reams AgroPrint 75 GSM copier paper with 09AALCK4750F1ZC',
        customer: { id: 'cust_test_06', name: 'Meera Corp', email: 'meera@example.com', role: 'b2b' },
      }),
    });
    assert(
      quoteChat.status === 200 &&
      Array.isArray(quoteChat.body.reply.richCards) &&
      quoteChat.body.reply.richCards.some((c) => c.type === 'bulk_quote'),
      'Generated live GSTIN validation & interactive B2B wholesale bulk quote card'
    );
    assert(typeof quoteChat.body.reply.confidenceScore === 'number' && quoteChat.body.reply.confidenceScore >= 90, 'Confidence score computed on verified backend calculation');

    const syncKbRes = await reqJson('/api/ai-support.php?action=sync_kb&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'sync_kb' }),
    });
    assert(syncKbRes.status === 200 && syncKbRes.body.success, 'Admin live Catalog & Policies sync to KB succeeded');

    // 10. 10-Minute Client Inactivity Auto-Close -> Ready for New Chat
    const unauthClose = await reqJson('/api/ai-support.php?action=close_inactive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'close_inactive', conversationId: quoteChat.body.conversation.conversationId, sessionToken: 'wrong_token_123' }),
    });
    assert(unauthClose.status === 403, 'Unauthorized token blocked from closing conversation');

    const closeRes = await reqJson('/api/ai-support.php?action=close_inactive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'close_inactive',
        conversationId: quoteChat.body.conversation.conversationId,
        sessionToken: quoteChat.body.conversation.sessionToken,
      }),
    });
    assert(
      closeRes.status === 200 &&
      closeRes.body.conversation.resolutionState === 'closed' &&
      closeRes.body.conversation.messages.some((m) => m.id.startsWith('msg_autoclose_')),
      '10-minute inactivity auto-close sends closing message & marks chat closed for New Chat'
    );

    // 11. Autonomous Engine: Zero-Click Self-Service + Auto-Assign + SLA Escalation + Server-Side Chat Auto-Close
    console.log('\n--- 11. Full Autonomous Support Engine ---');
    const storageDir = path.join(process.cwd(), 'data', 'storage');
    const readSt = (name, fb = []) => {
      const fp = path.join(storageDir, `${name}.json`);
      return fs.existsSync(fp) ? JSON.parse(fs.readFileSync(fp, 'utf8')) : fb;
    };
    const writeSt = (name, data) => {
      fs.writeFileSync(path.join(storageDir, `${name}.json`), JSON.stringify(data, null, 2), 'utf8');
    };

    const origOrders = readSt('b2c_orders', []);
    const testOrdId = `KM-AUTO-${Date.now()}`;
    writeSt('b2c_orders', [
      ...origOrders,
      {
        id: testOrdId,
        orderNumber: testOrdId,
        customerId: 'cust_test_02',
        customerEmail: 'neha@example.com',
        status: 'confirmed',
        paymentStatus: 'paid',
        total: 1499,
        invoiceNumber: 'INV-AUTO-001',
      },
    ]);

    const autoSelfChat = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Please resend my GST invoice email',
        customer: { id: 'cust_test_02', name: 'Neha Singh', email: 'neha@example.com', role: 'b2c' },
      }),
    });
    assert(
      autoSelfChat.status === 200 &&
        autoSelfChat.body.reply.actionsExecuted?.some((a) => a.tool === 'auto_self_service_resend_gst_invoice' && a.status === 'verified'),
      'Zero-click autonomous GST invoice self-service executed inside chat turn'
    );
    writeSt('b2c_orders', origOrders);

    // Seed an unassigned recent ticket, an SLA-overdue (>30h) ticket, and an inactive >15m conversation
    const stale30h = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
    const stale15m = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const origTickets = readSt('support_tickets', []);
    const unassNum = `KM-SUP-2026-990001`;
    const slaNum = `KM-SUP-2026-990002`;
    writeSt('support_tickets', [
      ...origTickets.filter((t) => t.ticketNumber !== unassNum && t.ticketNumber !== slaNum),
      {
        ticketNumber: unassNum,
        customerName: 'Auto Test',
        customerEmail: 'auto@example.com',
        department: 'General Customer Support',
        priority: 'normal',
        status: 'open',
        assignedExecutiveName: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        history: [],
      },
      {
        ticketNumber: slaNum,
        customerName: 'SLA Test',
        customerEmail: 'sla@example.com',
        department: 'Shipping & Logistics',
        priority: 'normal',
        status: 'open',
        assignedExecutiveName: 'Aarav Sharma',
        createdAt: stale30h,
        updatedAt: stale30h,
        history: [],
      },
    ]);

    const origConvs = readSt('ai_conversations', []);
    const staleConvId = `conv_auto_stale_${Date.now()}`;
    writeSt('ai_conversations', [
      ...origConvs,
      {
        conversationId: staleConvId,
        sessionToken: 'tok_stale',
        customerEmail: 'stale@example.com',
        detectedLanguage: 'en',
        resolutionState: 'awaiting_confirmation',
        messages: [
          { id: 'm1', role: 'user', content: 'Hello', timestamp: stale15m },
          { id: 'm2', role: 'assistant', content: 'Hi! How can I help?', timestamp: stale15m },
        ],
        createdAt: stale15m,
        updatedAt: stale15m,
      },
    ]);

    const autoRunRes = await reqJson('/api/ai-support.php?action=run_autonomous&admin_role=super_admin', {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ action: 'run_autonomous', force: true }),
    });
    assert(
      autoRunRes.status === 200 &&
        autoRunRes.body.success &&
        autoRunRes.body.summary.ticketsAutoAssigned >= 1 &&
        autoRunRes.body.summary.slaEscalated >= 1 &&
        autoRunRes.body.summary.chatsAutoClosed >= 1,
      'Autonomous Engine cycle auto-assigned tickets, escalated overdue SLA, and auto-closed inactive chats'
    );

    const updatedTickets = readSt('support_tickets', []);
    const unassAfter = updatedTickets.find((t) => t.ticketNumber === unassNum);
    const slaAfter = updatedTickets.find((t) => t.ticketNumber === slaNum);
    assert(Boolean(unassAfter?.assignedExecutiveName), 'Unassigned ticket automatically assigned to support executive');
    assert(slaAfter?.status === 'escalated' && slaAfter?.slaBreachedEscalated === true, 'SLA-overdue ticket auto-escalated cleanly');

    const updatedConvs = readSt('ai_conversations', []);
    const staleAfter = updatedConvs.find((c) => c.conversationId === staleConvId);
    assert(staleAfter?.resolutionState === 'closed', 'Inactive >10m conversation auto-closed server-side');

    // 12. Human-Like Conversational AI: Multi-Turn Contextual Memory, Hinglish Empathy, Typo Normalization & Multi-Issue Handling
    console.log('\n--- 12. Human-Like Conversational Memory, Hinglish Empathy & Multi-Issue Handling ---');
    const cTurn1 = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'I am unable to logni to my account',
        customer: { id: 'cust_mem_01', name: 'Kabir Rao', role: 'guest' },
      }),
    });
    assert(
      cTurn1.status === 200 && /otp issue/i.test(cTurn1.body.reply.content) && /password/i.test(cTurn1.body.reply.content),
      'Turn 1 (with typo logni) clarifies OTP vs Password naturally'
    );

    const cTurn2 = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: cTurn1.body.conversation.conversationId,
        sessionToken: cTurn1.body.conversation.sessionToken,
        message: 'OTP issue',
        customer: { id: 'cust_mem_01', name: 'Kabir Rao', role: 'guest' },
      }),
    });
    assert(
      cTurn2.status === 200 && /email/i.test(cTurn2.body.reply.content) && /mobile/i.test(cTurn2.body.reply.content),
      'Turn 2 remembers login context and asks whether OTP fails on email or mobile'
    );

    const cTurn3 = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: cTurn1.body.conversation.conversationId,
        sessionToken: cTurn1.body.conversation.sessionToken,
        message: 'Neither',
        customer: { id: 'cust_mem_01', name: 'Kabir Rao', role: 'guest' },
      }),
    });
    assert(
      cTurn3.status === 200 &&
        /either your registered email or mobile/i.test(cTurn3.body.reply.content) &&
        cTurn3.body.conversation.contextMemory?.otpChannelsFailed?.length === 2,
      'Turn 3 remembers both failed OTP channels without re-asking original login issue'
    );

    const cTurn4 = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        conversationId: cTurn1.body.conversation.conversationId,
        sessionToken: cTurn1.body.conversation.sessionToken,
        message: 'I already tried checking spam and resending otp, still stuck',
        customer: { id: 'cust_mem_01', name: 'Kabir Rao', role: 'guest' },
      }),
    });
    assert(
      cTurn4.status === 200 &&
        /avoid repeating/i.test(cTurn4.body.reply.content) &&
        /continue with google/i.test(cTurn4.body.reply.content),
      'Turn 4 avoids repeating unsuccessful steps and offers alternative troubleshooting'
    );

    const hinglishEmp = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Bhai mera pymnt cut gya h lekin order show nhi ho rha',
        customer: { id: 'cust_mem_02', name: 'Riya Gupta', email: 'riya@example.com', role: 'b2c' },
      }),
    });
    assert(
      hinglishEmp.status === 200 &&
        hinglishEmp.body.reply.detectedLanguage === 'hinglish' &&
        /samajh gaya/i.test(hinglishEmp.body.reply.content) &&
        /order id|payment reference/i.test(hinglishEmp.body.reply.content),
      'Hinglish payment query with typos answered empathetically in natural Hinglish'
    );

    const multiIssue = await reqJson('/api/ai-support.php?action=chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'My payment failed and how do I download my gst invoice and ebook pdf?',
        customer: { id: 'cust_mem_03', name: 'Ankit Sharma', email: 'ankit@example.com', role: 'b2c' },
      }),
    });
    assert(
      multiIssue.status === 200 &&
        multiIssue.body.reply.actionsExecuted?.some((a) => a.tool === 'multi_issue_resolution') &&
        /gst tax invoice/i.test(multiIssue.body.reply.content) &&
        /e-book/i.test(multiIssue.body.reply.content),
      'Multiple problems in one message detected and addressed separately'
    );

    console.log('\n================================================================================');
    console.log(`  ALL KOGNITI AI SUPPORT E2E TESTS PASSED: ${passed}/${total} (100% SUCCESS)`);
    console.log('================================================================================\n');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

run().catch((err) => {
  console.error('\nAI Support E2E suite failed:', err);
  process.exit(1);
});
