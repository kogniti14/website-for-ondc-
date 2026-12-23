<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - KOGNITI AI Support REST Dispatcher (PHP)
 * Production Hostinger LiteSpeed / Apache Backend
 */

require_once __DIR__ . '/ai-support-lib.php';

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && (
    strpos($origin, 'kognitiminds.com') !== false ||
    strpos($origin, 'localhost') !== false ||
    strpos($origin, '127.0.0.1') !== false
)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header('Access-Control-Allow-Origin: *');
}
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, Accept, Origin, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function aiJsonOut($data, $status = 200) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code($status);
    echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string)($_GET['action'] ?? '')));

// ---------------------------------------------------------------------------
// GET Endpoints
// ---------------------------------------------------------------------------
if ($method === 'GET') {
    if ($action === 'attachment') {
        $file = basename(trim((string)($_GET['file'] ?? '')));
        $convId = trim((string)($_GET['conversationId'] ?? ''));
        $tktNum = trim((string)($_GET['ticketNumber'] ?? ''));
        $sessionToken = trim((string)($_GET['sessionToken'] ?? ''));
        $reqEmail = strtolower(trim((string)($_GET['email'] ?? '')));
        $reqCustId = trim((string)($_GET['customerId'] ?? ''));

        if ($file === '') aiJsonOut(['success' => false, 'error' => 'File required'], 400);

        $authorized = aiIsAdminAuthorized();
        if (!$authorized && $convId !== '') {
            foreach (aiReadCollection('ai_conversations', []) as $c) {
                if (($c['conversationId'] ?? '') === $convId) {
                    $tokOk = $sessionToken !== '' && ($c['sessionToken'] ?? '') === $sessionToken;
                    $custOk = $reqCustId !== '' && ($c['customerId'] ?? '') === $reqCustId;
                    $emailOk = $reqEmail !== '' && strtolower((string)($c['customerEmail'] ?? '')) === $reqEmail;
                    if ($tokOk || $custOk || $emailOk) { $authorized = true; }
                    break;
                }
            }
        }
        if (!$authorized && $tktNum !== '') {
            foreach (aiReadCollection('support_tickets', []) as $t) {
                if (strcasecmp((string)($t['ticketNumber'] ?? ''), $tktNum) === 0) {
                    $custOk = $reqCustId !== '' && ($t['customerId'] ?? '') === $reqCustId;
                    $emailOk = $reqEmail !== '' && strtolower((string)($t['customerEmail'] ?? '')) === $reqEmail;
                    if ($custOk || $emailOk) { $authorized = true; }
                    break;
                }
            }
        }
        if (!$authorized) {
            aiJsonOut(['success' => false, 'error' => 'Unauthorized: Attachment access restricted to ticket/conversation owner or admin.'], 403);
        }

        $fp = aiGetStorageDir() . '/support_attachments/' . $file;
        if (!is_file($fp)) aiJsonOut(['success' => false, 'error' => 'Attachment not found'], 404);
        $ext = strtolower(pathinfo($fp, PATHINFO_EXTENSION));
        $mimeMap = [
            'png' => 'image/png',
            'jpg' => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'pdf' => 'application/pdf',
        ];
        header('Content-Type: ' . ($mimeMap[$ext] ?? 'application/octet-stream'));
        header('Content-Disposition: inline; filename="' . str_replace('"', '', $file) . '"');
        header('Content-Length: ' . filesize($fp));
        readfile($fp);
        exit;
    }

    if ($action === 'config') {
        $isAdmin = aiIsAdminAuthorized();
        $settings = aiGetSettings($isAdmin);
        aiSeedKnowledgeBaseIfNeeded();
        if (!$isAdmin) {
            unset($settings['systemInstructions'], $settings['escalationRules'], $settings['priorityRules']);
        }
        aiJsonOut([
            'success' => true,
            'settings' => $settings,
            'humanOnline' => aiIsHumanSupportOnline($settings),
            'timestamp' => gmdate('c'),
        ]);
    }

    if ($action === 'conversation') {
        $convId = trim((string)($_GET['conversationId'] ?? ''));
        $sessionToken = trim((string)($_GET['sessionToken'] ?? ''));
        $reqEmail = strtolower(trim((string)($_GET['email'] ?? '')));
        $reqCustId = trim((string)($_GET['customerId'] ?? ''));
        if ($convId === '') aiJsonOut(['success' => false, 'error' => 'conversationId is required'], 400);

        $convs = aiReadCollection('ai_conversations', []);
        foreach ($convs as $c) {
            if (($c['conversationId'] ?? '') === $convId) {
                $isOwner = aiIsAdminAuthorized()
                    || ($sessionToken !== '' && ($c['sessionToken'] ?? '') === $sessionToken)
                    || ($reqCustId !== '' && ($c['customerId'] ?? '') === $reqCustId)
                    || ($reqEmail !== '' && strtolower((string)($c['customerEmail'] ?? '')) === $reqEmail);
                if (!$isOwner) aiJsonOut(['success' => false, 'error' => 'Forbidden: Not conversation owner'], 403);
                aiJsonOut(['success' => true, 'conversation' => $c]);
            }
        }
        aiJsonOut(['success' => false, 'error' => 'Conversation not found'], 404);
    }

    if ($action === 'my_conversations') {
        $sessionToken = trim((string)($_GET['sessionToken'] ?? ''));
        $reqEmail = strtolower(trim((string)($_GET['email'] ?? '')));
        $reqCustId = trim((string)($_GET['customerId'] ?? ''));
        if ($sessionToken === '' && $reqEmail === '' && $reqCustId === '') {
            aiJsonOut(['success' => true, 'conversations' => []]);
        }
        $convs = array_values(array_filter(aiReadCollection('ai_conversations', []), function ($c) use ($sessionToken, $reqEmail, $reqCustId) {
            return ($sessionToken !== '' && ($c['sessionToken'] ?? '') === $sessionToken)
                || ($reqCustId !== '' && ($c['customerId'] ?? '') === $reqCustId)
                || ($reqEmail !== '' && strtolower((string)($c['customerEmail'] ?? '')) === $reqEmail);
        }));
        usort($convs, function ($a, $b) { return strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? '')); });
        aiJsonOut(['success' => true, 'conversations' => array_slice($convs, 0, 20)]);
    }

    // Admin Endpoints
    if ($action === 'conversations') {
        if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
        $list = aiReadCollection('ai_conversations', []);
        usort($list, function ($a, $b) { return strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? '')); });
        aiJsonOut(['success' => true, 'conversations' => array_slice($list, 0, 200)]);
    }

    if ($action === 'analytics') {
        if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
        $range = strtolower(trim((string)($_GET['range'] ?? '30d')));
        $from = trim((string)($_GET['from'] ?? ''));
        $to = trim((string)($_GET['to'] ?? ''));
        aiJsonOut(['success' => true, 'analytics' => aiComputeAnalytics($range, $from, $to)]);
    }

    if ($action === 'kb') {
        $docs = aiSeedKnowledgeBaseIfNeeded();
        if (!aiIsAdminAuthorized()) {
            $docs = array_values(array_filter($docs, function ($d) { return !empty($d['approved']); }));
        }
        aiJsonOut(['success' => true, 'documents' => $docs]);
    }

    if ($action === 'suggestions') {
        if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
        $list = aiReadCollection('ai_kb_suggestions', []);
        aiJsonOut(['success' => true, 'suggestions' => $list]);
    }

    if ($action === 'audit_logs') {
        if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
        $list = aiReadCollection('ai_audit_logs', []);
        aiJsonOut(['success' => true, 'logs' => array_slice($list, 0, 250)]);
    }

    if ($action === 'executives') {
        if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
        $admins = aiReadCollection('admin_users', []);
        $execs = [];
        foreach ($admins as $a) {
            if (($a['status'] ?? 'approved') !== 'approved') continue;
            $r = strtolower((string)($a['role'] ?? ''));
            $d = strtolower((string)($a['department'] ?? ''));
            $n = (string)($a['name'] ?? '');
            if ($r === 'super_admin' || stripos($d, 'founder') !== false || stripos($n, 'shaurya') !== false) continue;
            $execs[] = [
                'id' => $a['id'] ?? '',
                'name' => $n !== '' ? $n : ($a['userId'] ?? 'Support Executive'),
                'email' => $a['email'] ?? 'support@kognitiminds.com',
                'role' => $a['role'] ?? 'support_executive',
                'department' => $a['department'] ?? 'Customer Support',
            ];
        }
        $execs[] = ['id' => 'exec_support_01', 'name' => 'Aarav Sharma', 'email' => 'support@kognitiminds.com', 'role' => 'support_executive', 'department' => 'General Customer Support'];
        $execs[] = ['id' => 'exec_support_02', 'name' => 'Priya Verma', 'email' => 'support@kognitiminds.com', 'role' => 'senior_support', 'department' => 'Payment & Finance Support'];
        aiJsonOut(['success' => true, 'executives' => $execs]);
    }

    aiJsonOut(['status' => 'ok', 'service' => 'kogniti-ai-support', 'timestamp' => gmdate('c')]);
}

// ---------------------------------------------------------------------------
// POST Endpoints
// ---------------------------------------------------------------------------
$raw = file_get_contents('php://input');
$body = json_decode((string)$raw, true);
if (!is_array($body)) $body = [];
$postAction = strtolower(trim((string)($action ?: ($body['action'] ?? 'chat'))));

// Upload Attachment (Images/PDF up to 5MB, validated strictly)
if ($postAction === 'upload') {
    if (!aiCheckRateLimit('upload', 20, 60)) {
        aiJsonOut(['success' => false, 'error' => 'Too many uploads. Please wait a minute.'], 429);
    }
    $dataStr = (string)($body['base64'] ?? $body['fileData'] ?? '');
    $origName = basename((string)($body['fileName'] ?? 'attachment.png'));
    if ($dataStr === '') aiJsonOut(['success' => false, 'error' => 'Attachment file data is required.'], 400);

    $mimeType = '';
    if (preg_match('/^data:([^;]+);base64,(.*)$/s', $dataStr, $m)) {
        $mimeType = strtolower(trim($m[1]));
        $rawBin = base64_decode($m[2], true);
    } else {
        $rawBin = base64_decode($dataStr, true);
    }
    if ($rawBin === false || strlen($rawBin) === 0) {
        aiJsonOut(['success' => false, 'error' => 'Invalid base64 attachment payload.'], 400);
    }
    if (strlen($rawBin) > 5 * 1024 * 1024) {
        aiJsonOut(['success' => false, 'error' => 'Attachment exceeds 5 MB security limit.'], 400);
    }

    $allowedMimes = [
        'image/png' => 'png',
        'image/jpeg' => 'jpg',
        'image/jpg' => 'jpg',
        'image/webp' => 'webp',
        'application/pdf' => 'pdf',
    ];
    if (class_exists('finfo')) {
        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $detected = strtolower((string)$finfo->buffer($rawBin));
        if ($detected !== '' && isset($allowedMimes[$detected])) $mimeType = $detected;
    }
    if (!isset($allowedMimes[$mimeType])) {
        aiJsonOut(['success' => false, 'error' => 'Unsupported file format. Only PNG, JPG, WEBP, and PDF files are permitted.'], 400);
    }
    $ext = $allowedMimes[$mimeType];
    $safeName = 'sup_' . time() . '_' . bin2hex(random_bytes(5)) . '.' . $ext;
    $dir = aiGetStorageDir() . '/support_attachments';
    if (!file_exists($dir)) @mkdir($dir, 0755, true);
    file_put_contents($dir . '/' . $safeName, $rawBin);
    // Block script execution inside attachment folder
    if (!file_exists($dir . '/.htaccess')) {
        @file_put_contents($dir . '/.htaccess', "Require all denied\nphp_flag engine off\n");
    }

    aiAuditLog((string)($body['customerEmail'] ?? 'guest'), 'customer', 'attachment_uploaded', $safeName, $origName);
    aiJsonOut([
        'success' => true,
        'attachment' => [
            'id' => 'att_' . bin2hex(random_bytes(4)),
            'fileName' => substr(preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName), 0, 80),
            'storedFile' => $safeName,
            'mimeType' => $mimeType,
            'size' => strlen($rawBin),
            'url' => '/api/ai-support.php?action=attachment&file=' . urlencode($safeName),
            'uploadedAt' => gmdate('c'),
        ],
    ]);
}

// Conversational AI Turn
if ($postAction === 'chat') {
    if (!aiCheckRateLimit('chat', 45, 60)) {
        aiJsonOut(['success' => false, 'error' => 'Rate limit exceeded. Please wait briefly before sending more messages.'], 429);
    }
    $settings = aiGetSettings(false);
    if (empty($settings['enabled'])) {
        aiJsonOut(['success' => false, 'error' => 'KOGNITI AI Support is currently disabled by Admin. Please use Support Ticket form or email support@kognitiminds.com.'], 503);
    }

    $rawMsg = trim((string)($body['message'] ?? ''));
    $attachments = is_array($body['attachments'] ?? null) ? $body['attachments'] : [];
    if ($rawMsg === '' && count($attachments) === 0) {
        aiJsonOut(['success' => false, 'error' => 'Message cannot be empty.'], 400);
    }

    $hadSensitive = false;
    $cleanMsg = aiMaskSensitiveInput($rawMsg, $hadSensitive);
    $convId = trim((string)($body['conversationId'] ?? ''));
    $sessionToken = trim((string)($body['sessionToken'] ?? '')) ?: bin2hex(random_bytes(16));
    $contextUser = is_array($body['customer'] ?? null) ? $body['customer'] : [];

    $now = gmdate('c');
    $conv = null;

    aiWithLock('ai_conversations', function () use (&$conv, $convId, $sessionToken, $contextUser, $cleanMsg, $attachments, $now, $settings) {
        $convs = aiReadCollection('ai_conversations', []);
        $foundIdx = -1;
        if ($convId !== '') {
            foreach ($convs as $i => $c) {
                if (($c['conversationId'] ?? '') === $convId) { $foundIdx = $i; break; }
            }
        }
        if ($foundIdx >= 0) {
            $conv = $convs[$foundIdx];
        } else {
            $conv = [
                'conversationId' => $convId !== '' ? $convId : ('conv_' . bin2hex(random_bytes(8))),
                'sessionToken' => $sessionToken,
                'customerId' => trim((string)($contextUser['id'] ?? '')),
                'customerName' => trim((string)($contextUser['name'] ?? '')),
                'customerEmail' => trim((string)($contextUser['email'] ?? '')),
                'customerPhone' => trim((string)($contextUser['phone'] ?? '')),
                'customerRole' => trim((string)($contextUser['role'] ?? 'guest')),
                'issueCategory' => 'Other Issues',
                'issueSubcategory' => 'General Inquiry',
                'department' => 'General Customer Support',
                'priority' => 'normal',
                'resolutionState' => 'active',
                'noAttemptCount' => 0,
                'troubleshootingSteps' => [],
                'aiSuggestedResolution' => '',
                'attachments' => [],
                'criticalFlags' => [],
                'aiResponseTimesMs' => [],
                'messages' => [
                    [
                        'id' => 'msg_welcome_' . time(),
                        'role' => 'assistant',
                        'senderName' => $settings['assistantName'],
                        'content' => $settings['welcomeMessage'],
                        'timestamp' => $now,
                    ]
                ],
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $convs[] = $conv;
        }

        // Update customer profile if they signed in mid-chat
        if (!empty($contextUser['id']) && empty($conv['customerId'])) $conv['customerId'] = $contextUser['id'];
        if (!empty($contextUser['name']) && empty($conv['customerName'])) $conv['customerName'] = $contextUser['name'];
        if (!empty($contextUser['email']) && empty($conv['customerEmail'])) $conv['customerEmail'] = $contextUser['email'];
        if (!empty($contextUser['phone']) && empty($conv['customerPhone'])) $conv['customerPhone'] = $contextUser['phone'];

        if (count($attachments) > 0) {
            $conv['attachments'] = array_values(array_merge($conv['attachments'] ?? [], $attachments));
        }

        $conv['messages'][] = [
            'id' => 'msg_' . bin2hex(random_bytes(5)),
            'role' => 'user',
            'senderName' => $conv['customerName'] ?: 'Customer',
            'content' => $cleanMsg ?: '[Uploaded Attachment]',
            'attachments' => $attachments,
            'timestamp' => $now,
        ];

        $idx = $foundIdx >= 0 ? $foundIdx : (count($convs) - 1);
        $convs[$idx] = $conv;
        aiWriteCollection('ai_conversations', $convs, false);
    });

    // Run diagnostic engine & build reply
    $preferredLang = strtolower(trim((string)($body['preferredLanguage'] ?? 'auto')));
    $diag = aiRunBackendDiagnosticsAndBuildReply($cleanMsg, $conv, $contextUser, $preferredLang);
    $replyText = $diag['reply'];
    if ($hadSensitive) {
        $replyText = "⚠️ **Security Notice:** For your protection under Indian data protection standards, never share passwords, OTPs, PINs, or card/CVV numbers in chat. Sensitive details have been masked.\n\n" . $replyText;
    }

    $aiMsg = [
        'id' => 'msg_' . bin2hex(random_bytes(5)),
        'role' => 'assistant',
        'senderName' => $settings['assistantName'],
        'content' => $replyText,
        'detectedEntities' => $diag['entities'] ?? [],
        'actionsExecuted' => $diag['actions'] ?? [],
        'richCards' => $diag['richCards'] ?? [],
        'suggestedQuickReplies' => $diag['quickReplies'] ?? [],
        'askSatisfactionPrompt' => !empty($diag['askSatisfactionPrompt']),
        'linkedTicketNumber' => $diag['ticket']['ticketNumber'] ?? ($conv['linkedTicketNumber'] ?? ''),
        'confidenceScore' => $diag['confidenceScore'] ?? 90,
        'detectedLanguage' => $diag['detectedLanguage'] ?? 'en',
        'sentiment' => $diag['sentiment'] ?? 'calm',
        'responseTimeMs' => $diag['responseTimeMs'] ?? 0,
        'timestamp' => gmdate('c'),
    ];

    aiWithLock('ai_conversations', function () use (&$conv, $aiMsg, $diag) {
        $convs = aiReadCollection('ai_conversations', []);
        foreach ($convs as $i => $c) {
            if (($c['conversationId'] ?? '') === $conv['conversationId']) {
                $conv['messages'][] = $aiMsg;
                $conv['aiResponseTimesMs'][] = $diag['responseTimeMs'] ?? 0;
                $conv['avgConfidenceScore'] = $diag['confidenceScore'] ?? 90;
                $conv['updatedAt'] = gmdate('c');
                $convs[$i] = $conv;
                break;
            }
        }
        aiWriteCollection('ai_conversations', $convs, false);
    });

    aiJsonOut([
        'success' => true,
        'conversation' => $conv,
        'reply' => $aiMsg,
        'ticket' => $diag['ticket'] ?? null,
        'humanOnline' => aiIsHumanSupportOnline($settings),
    ]);
}

// Confirmation YES / NO / Feedback / Escalation Endpoint
if ($postAction === 'confirm_resolution') {
    $convId = trim((string)($body['conversationId'] ?? ''));
    $choice = strtolower(trim((string)($body['choice'] ?? ''))); // yes | no | escalate
    $followUpText = trim((string)($body['followUpMessage'] ?? ''));
    $rating = isset($body['rating']) && is_numeric($body['rating']) ? max(1, min(5, (int)$body['rating'])) : null;
    $feedbackText = trim((string)($body['feedback'] ?? ''));
    $contextUser = is_array($body['customer'] ?? null) ? $body['customer'] : [];

    if ($convId === '' || !in_array($choice, ['yes', 'no', 'escalate'], true)) {
        aiJsonOut(['success' => false, 'error' => 'conversationId and valid choice (yes|no|escalate) required'], 400);
    }

    $conv = null;
    aiWithLock('ai_conversations', function () use (&$conv, $convId, $contextUser) {
        $convs = aiReadCollection('ai_conversations', []);
        foreach ($convs as $i => $c) {
            if (($c['conversationId'] ?? '') === $convId) {
                if (!empty($contextUser['id']) && empty($c['customerId'])) $c['customerId'] = $contextUser['id'];
                if (!empty($contextUser['name']) && empty($c['customerName'])) $c['customerName'] = $contextUser['name'];
                if (!empty($contextUser['email']) && empty($c['customerEmail'])) $c['customerEmail'] = $contextUser['email'];
                $conv = $c;
                $convs[$i] = $c;
                break;
            }
        }
        aiWriteCollection('ai_conversations', $convs, false);
    });
    if (!$conv) aiJsonOut(['success' => false, 'error' => 'Conversation not found'], 404);

    $now = gmdate('c');
    $settings = aiGetSettings(false);
    $createdTicket = null;
    $newMsg = null;

    if ($choice === 'yes') {
        $conv['resolutionState'] = 'ai_resolved';
        $conv['resolvedAt'] = $now;
        if ($rating !== null) $conv['satisfactionRating'] = $rating;
        if ($feedbackText !== '') $conv['satisfactionFeedback'] = $feedbackText;
        $newMsg = [
            'id' => 'msg_' . bin2hex(random_bytes(5)),
            'role' => 'assistant',
            'senderName' => $settings['assistantName'],
            'content' => $rating !== null
                ? "Thank you for your **{$rating}/5** rating! We're glad **KOGNITI AI Support** resolved your issue. You can reopen this chat anytime if you need more help."
                : "Wonderful! I have marked your conversation as **Resolved**. Thank you for choosing **KOGNITI MINDS** — feel free to leave a quick satisfaction rating below!",
            'suggestedQuickReplies' => [],
            'askSatisfactionPrompt' => false,
            'timestamp' => $now,
        ];
        aiAuditLog($conv['customerEmail'] ?: 'guest', 'customer', 'ai_resolution_confirmed', $convId, "Rating: " . ($rating ?? 'none'));
    } elseif ($choice === 'no') {
        $conv['noAttemptCount'] = (int)($conv['noAttemptCount'] ?? 0) + 1;
        $maxNo = (int)($settings['escalationRules']['autoEscalateAfterNoCount'] ?? 2);

        if ($conv['noAttemptCount'] === 1 && $followUpText === '') {
            // 1st NO: Ask customer what is still wrong so AI gets one more attempt
            $conv['resolutionState'] = 'needs_followup';
            $newMsg = [
                'id' => 'msg_' . bin2hex(random_bytes(5)),
                'role' => 'assistant',
                'senderName' => $settings['assistantName'],
                'content' => "I'm sorry that didn't fully solve it yet. Could you tell me **what is still going wrong** (or share any Order ID / Payment ID / screenshot)? I'll investigate further right away, or you can speak with a human executive.",
                'suggestedQuickReplies' => ['Would you like to speak with a human support executive?'],
                'askSatisfactionPrompt' => false,
                'timestamp' => $now,
            ];
        } elseif ($conv['noAttemptCount'] === 1 && $followUpText !== '') {
            // Process AI's second opportunity with the customer's follow-up
            $hadSens = false;
            $cleanFollowUp = aiMaskSensitiveInput($followUpText, $hadSens);
            $conv['messages'][] = [
                'id' => 'msg_' . bin2hex(random_bytes(5)),
                'role' => 'user',
                'senderName' => $conv['customerName'] ?: 'Customer',
                'content' => $cleanFollowUp,
                'timestamp' => $now,
            ];
            $diag = aiRunBackendDiagnosticsAndBuildReply($cleanFollowUp, $conv, $contextUser);
            $createdTicket = $diag['ticket'] ?? null;
            $newMsg = [
                'id' => 'msg_' . bin2hex(random_bytes(5)),
                'role' => 'assistant',
                'senderName' => $settings['assistantName'],
                'content' => $diag['reply'],
                'actionsExecuted' => $diag['actions'] ?? [],
                'suggestedQuickReplies' => $diag['quickReplies'] ?? ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'],
                'askSatisfactionPrompt' => !$createdTicket,
                'linkedTicketNumber' => $createdTicket['ticketNumber'] ?? ($conv['linkedTicketNumber'] ?? ''),
                'timestamp' => gmdate('c'),
            ];
        } else {
            // Still unresolved after AI second attempt -> Automatically generate/update ticket & escalate!
            $conv['resolutionState'] = 'escalated';
            $conv['humanAgentRequired'] = true;
            $createdTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Customer remained unresolved after AI troubleshooting', true);
            $online = aiIsHumanSupportOnline($settings);
            $newMsg = [
                'id' => 'msg_' . bin2hex(random_bytes(5)),
                'role' => 'assistant',
                'senderName' => $settings['assistantName'],
                'content' => "Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$createdTicket['ticketNumber']}**\n\n"
                    . "I have preserved our entire conversation history, troubleshooting steps, and attachments for **{$createdTicket['department']}** (Assigned: **{$createdTicket['assignedExecutiveName']}**) so you won't have to repeat anything."
                    . ($online ? '' : "\n\n*(Notice: " . ($settings['workingHours']['offlineNotice'] ?? '') . ")*"),
                'linkedTicketNumber' => $createdTicket['ticketNumber'],
                'askSatisfactionPrompt' => false,
                'timestamp' => $now,
            ];
        }
    } else {
        // Explicit human escalation request
        $conv['resolutionState'] = 'escalated';
        $conv['humanAgentRequired'] = true;
        $createdTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Customer requested escalation to human support executive', true);
        $online = aiIsHumanSupportOnline($settings);
        $newMsg = [
            'id' => 'msg_' . bin2hex(random_bytes(5)),
            'role' => 'assistant',
            'senderName' => $settings['assistantName'],
            'content' => "Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$createdTicket['ticketNumber']}**\n\n"
                . "Assigned to **{$createdTicket['department']}** ({$createdTicket['assignedExecutiveName']}) with your complete conversation history."
                . ($online ? '' : "\n\n*(Notice: " . ($settings['workingHours']['offlineNotice'] ?? '') . ")*"),
            'linkedTicketNumber' => $createdTicket['ticketNumber'],
            'askSatisfactionPrompt' => false,
            'timestamp' => $now,
        ];
    }

    aiWithLock('ai_conversations', function () use (&$conv, $newMsg, $now) {
        $convs = aiReadCollection('ai_conversations', []);
        foreach ($convs as $i => $c) {
            if (($c['conversationId'] ?? '') === $conv['conversationId']) {
                if ($newMsg) $conv['messages'][] = $newMsg;
                $conv['updatedAt'] = $now;
                $convs[$i] = $conv;
                break;
            }
        }
        aiWriteCollection('ai_conversations', $convs, false);
    });

    aiJsonOut([
        'success' => true,
        'conversation' => $conv,
        'reply' => $newMsg,
        'ticket' => $createdTicket,
    ]);
}

// Record CSAT Rating / Feedback (for both AI conversation and Tickets; auto-reopens ticket on dissatisfaction!)
if ($postAction === 'submit_feedback') {
    $convId = trim((string)($body['conversationId'] ?? ''));
    $tktNum = trim((string)($body['ticketNumber'] ?? ''));
    $rating = isset($body['rating']) && is_numeric($body['rating']) ? max(1, min(5, (int)$body['rating'])) : 5;
    $satisfied = isset($body['satisfied']) ? (bool)$body['satisfied'] : ($rating >= 3);
    $feedback = trim((string)($body['feedback'] ?? ''));
    $settings = aiGetSettings(false);
    $threshold = (int)($settings['escalationRules']['autoReopenOnLowCsatThreshold'] ?? 2);
    $autoReopened = false;
    $updatedTicket = null;
    $now = gmdate('c');

    if ($convId !== '') {
        aiWithLock('ai_conversations', function () use ($convId, $rating, $feedback, $now) {
            $convs = aiReadCollection('ai_conversations', []);
            foreach ($convs as $i => $c) {
                if (($c['conversationId'] ?? '') === $convId) {
                    $convs[$i]['satisfactionRating'] = $rating;
                    $convs[$i]['satisfactionFeedback'] = $feedback;
                    $convs[$i]['updatedAt'] = $now;
                    break;
                }
            }
            aiWriteCollection('ai_conversations', $convs, false);
        });
    }

    if ($tktNum !== '') {
        aiWithLock('support_tickets', function () use ($tktNum, $rating, $satisfied, $feedback, $threshold, &$autoReopened, &$updatedTicket, $now) {
            $tickets = aiReadCollection('support_tickets', []);
            foreach ($tickets as $i => $t) {
                if (strcasecmp((string)($t['ticketNumber'] ?? ''), $tktNum) === 0) {
                    $t['satisfactionRating'] = $rating;
                    $t['satisfactionFeedback'] = $feedback;
                    $t['satisfactionStatus'] = $satisfied ? 'satisfied' : 'dissatisfied';
                    $t['updatedAt'] = $now;

                    // Feature 3: Customer Satisfaction Monitoring -> Auto-reopen & forward to senior executive if dissatisfied
                    if (!$satisfied || $rating <= $threshold) {
                        $autoReopened = true;
                        $t['status'] = 'escalated';
                        $t['priority'] = 'urgent';
                        $t['resolvedAt'] = '';
                        $t['reopenedCount'] = (int)($t['reopenedCount'] ?? 0) + 1;
                        $t['assignedExecutiveName'] = 'Priya Verma (Senior Support Escalation)';
                        $t['history'][] = [
                            'timestamp' => $now,
                            'status' => 'escalated',
                            'note' => "Auto-reopened due to customer dissatisfaction (CSAT {$rating}/5): " . ($feedback ?: 'No extra details'),
                            'updatedBy' => 'Customer Satisfaction Monitor',
                        ];
                    }
                    $tickets[$i] = $t;
                    $updatedTicket = $t;
                    aiWriteCollection('support_tickets', $tickets, false);
                    break;
                }
            }
        });
        if ($autoReopened && $updatedTicket) {
            aiDispatchResendEmail(
                $settings['humanHandoverSettings']['notifySupportEmail'] ?? 'support@kognitiminds.com',
                "[AUTO-REOPENED LOW CSAT #{$updatedTicket['ticketNumber']}] Customer Dissatisfied ({$rating}/5)",
                "<p>Ticket <strong>#{$updatedTicket['ticketNumber']}</strong> was automatically reopened and escalated to Senior Support due to customer dissatisfaction ({$rating}/5).<br/>Feedback: " . htmlspecialchars($feedback) . "</p>",
                $updatedTicket['customerEmail'] ?? ''
            );
            aiAuditLog($updatedTicket['customerEmail'] ?? 'customer', 'system', 'ticket_auto_reopened_low_csat', $updatedTicket['ticketNumber'], "Rating {$rating}/5");
        }
    }

    aiJsonOut([
        'success' => true,
        'autoReopened' => $autoReopened,
        'ticket' => $updatedTicket,
    ]);
}

// Admin: Save AI Configuration & Optional Server-Side LLM Key Vault
if ($postAction === 'save_settings') {
    if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
    $current = aiGetSettings(false);
    $updated = array_replace_recursive($current, [
        'enabled' => isset($body['enabled']) ? (bool)$body['enabled'] : $current['enabled'],
        'assistantName' => trim((string)($body['assistantName'] ?? $current['assistantName'])),
        'welcomeMessage' => trim((string)($body['welcomeMessage'] ?? $current['welcomeMessage'])),
        'systemInstructions' => trim((string)($body['systemInstructions'] ?? $current['systemInstructions'])),
        'llmProvider' => in_array($body['llmProvider'] ?? '', ['built_in', 'gemini', 'openai'], true) ? $body['llmProvider'] : $current['llmProvider'],
        'llmModel' => trim((string)($body['llmModel'] ?? $current['llmModel'])),
        'escalationRules' => is_array($body['escalationRules'] ?? null) ? array_merge($current['escalationRules'], $body['escalationRules']) : $current['escalationRules'],
        'priorityRules' => is_array($body['priorityRules'] ?? null) ? array_merge($current['priorityRules'], $body['priorityRules']) : $current['priorityRules'],
        'workingHours' => is_array($body['workingHours'] ?? null) ? array_merge($current['workingHours'], $body['workingHours']) : $current['workingHours'],
        'humanHandoverSettings' => is_array($body['humanHandoverSettings'] ?? null) ? array_merge($current['humanHandoverSettings'], $body['humanHandoverSettings']) : $current['humanHandoverSettings'],
        'updatedAt' => gmdate('c'),
        'updatedBy' => trim((string)($body['updatedBy'] ?? 'Admin')),
    ]);
    aiWriteCollection('ai_support_settings', $updated, true);

    // Optional server-only API key persistence (never returned in plaintext)
    $gemKey = trim((string)($body['geminiApiKey'] ?? ''));
    $oaiKey = trim((string)($body['openaiApiKey'] ?? ''));
    if ($gemKey !== '' || $oaiKey !== '') {
        $vaultPath = aiGetStorageDir() . '/.ai_secrets.json';
        $vault = file_exists($vaultPath) ? (json_decode((string)file_get_contents($vaultPath), true) ?: []) : [];
        if ($gemKey !== '') $vault['GEMINI_API_KEY'] = $gemKey;
        if ($oaiKey !== '') $vault['OPENAI_API_KEY'] = $oaiKey;
        file_put_contents($vaultPath, json_encode($vault, JSON_PRETTY_PRINT), LOCK_EX);
    }

    aiAuditLog($updated['updatedBy'], 'admin', 'ai_settings_updated', 'ai_support_settings', "Provider: {$updated['llmProvider']}, Enabled: " . ($updated['enabled'] ? 'true' : 'false'));
    aiJsonOut(['success' => true, 'settings' => aiGetSettings(true)]);
}

// Admin: Knowledge Base CRUD
if ($postAction === 'kb_save') {
    if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
    $title = trim((string)($body['title'] ?? ''));
    $content = trim((string)($body['content'] ?? ''));
    if ($title === '' || $content === '') aiJsonOut(['success' => false, 'error' => 'Title and content are required'], 400);
    $id = trim((string)($body['id'] ?? ''));
    $now = gmdate('c');
    $savedDoc = null;

    aiWithLock('ai_kb_documents', function () use (&$savedDoc, $id, $title, $content, $body, $now) {
        $docs = aiSeedKnowledgeBaseIfNeeded();
        $keywords = is_array($body['keywords'] ?? null)
            ? array_values(array_filter(array_map('trim', $body['keywords'])))
            : array_values(array_filter(array_map('trim', explode(',', (string)($body['keywords'] ?? '')))));
        $entry = [
            'id' => $id !== '' ? $id : ('kb_' . bin2hex(random_bytes(5))),
            'title' => $title,
            'category' => trim((string)($body['category'] ?? 'General Customer Support')),
            'content' => $content,
            'keywords' => $keywords,
            'sourceType' => in_array($body['sourceType'] ?? '', ['policy', 'faq', 'pdf_doc', 'learned_solution', 'catalog'], true) ? $body['sourceType'] : 'faq',
            'fileUrl' => trim((string)($body['fileUrl'] ?? '')),
            'fileName' => trim((string)($body['fileName'] ?? '')),
            'approved' => !isset($body['approved']) || (bool)$body['approved'],
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => trim((string)($body['createdBy'] ?? 'Admin')),
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        $found = false;
        foreach ($docs as $i => $d) {
            if (($d['id'] ?? '') === $entry['id']) {
                $entry['usageCount'] = $d['usageCount'] ?? 0;
                $entry['helpfulCount'] = $d['helpfulCount'] ?? 0;
                $entry['createdAt'] = $d['createdAt'] ?? $now;
                $docs[$i] = $entry;
                $found = true;
                break;
            }
        }
        if (!$found) array_unshift($docs, $entry);
        aiWriteCollection('ai_kb_documents', $docs, false);
        $savedDoc = $entry;
    });
    aiAuditLog((string)($body['createdBy'] ?? 'Admin'), 'admin', 'kb_document_saved', $savedDoc['id'], $title);
    aiJsonOut(['success' => true, 'document' => $savedDoc]);
}

if ($postAction === 'kb_delete') {
    if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
    $id = trim((string)($body['id'] ?? ''));
    if ($id === '') aiJsonOut(['success' => false, 'error' => 'Document id required'], 400);
    aiWithLock('ai_kb_documents', function () use ($id) {
        $docs = array_values(array_filter(aiReadCollection('ai_kb_documents', []), function ($d) use ($id) {
            return ($d['id'] ?? '') !== $id;
        }));
        aiWriteCollection('ai_kb_documents', $docs, false);
    });
    aiAuditLog('Admin', 'admin', 'kb_document_deleted', $id, '');
    aiJsonOut(['success' => true]);
}

// Admin: Approve or Reject Self-Learning KB Suggestion
if ($postAction === 'suggestion_review') {
    if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
    $id = trim((string)($body['id'] ?? ''));
    $decision = strtolower(trim((string)($body['decision'] ?? ''))); // approve | reject
    if ($id === '' || !in_array($decision, ['approve', 'reject'], true)) {
        aiJsonOut(['success' => false, 'error' => 'Valid suggestion id and decision (approve|reject) required'], 400);
    }
    $now = gmdate('c');
    $reviewedBy = trim((string)($body['reviewedBy'] ?? 'Admin'));
    $createdDoc = null;
    $updatedSug = null;

    aiWithLock('ai_kb_suggestions', function () use ($id, $decision, $body, $now, $reviewedBy, &$createdDoc, &$updatedSug) {
        $list = aiReadCollection('ai_kb_suggestions', []);
        foreach ($list as $i => $s) {
            if (($s['id'] ?? '') === $id) {
                $s['status'] = $decision === 'approve' ? 'approved' : 'rejected';
                $s['reviewedBy'] = $reviewedBy;
                $s['reviewedAt'] = $now;
                $s['updatedAt'] = $now;
                if (!empty($body['title'])) $s['proposedTitle'] = trim((string)$body['title']);
                if (!empty($body['content'])) $s['proposedContent'] = trim((string)$body['content']);
                $list[$i] = $s;
                $updatedSug = $s;
                aiWriteCollection('ai_kb_suggestions', $list, false);
                break;
            }
        }
    });

    if (!$updatedSug) aiJsonOut(['success' => false, 'error' => 'Suggestion not found'], 404);

    if ($decision === 'approve') {
        aiWithLock('ai_kb_documents', function () use ($updatedSug, $reviewedBy, $now, &$createdDoc) {
            $docs = aiSeedKnowledgeBaseIfNeeded();
            $createdDoc = [
                'id' => 'kb_learn_' . bin2hex(random_bytes(5)),
                'title' => $updatedSug['proposedTitle'],
                'category' => $updatedSug['department'] ?? $updatedSug['issueCategory'],
                'content' => $updatedSug['proposedContent'],
                'keywords' => $updatedSug['proposedKeywords'] ?? [],
                'sourceType' => 'learned_solution',
                'approved' => true,
                'usageCount' => 0,
                'helpfulCount' => 0,
                'createdBy' => $reviewedBy,
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            array_unshift($docs, $createdDoc);
            aiWriteCollection('ai_kb_documents', $docs, false);
        });
    }

    aiAuditLog($reviewedBy, 'admin', "kb_suggestion_{$decision}", $id, $updatedSug['proposedTitle']);
    aiJsonOut(['success' => true, 'suggestion' => $updatedSug, 'document' => $createdDoc]);
}

// Safe Self-Service Action Execution (Authenticated Customer Only)
if ($postAction === 'execute_action') {
    $act = strtolower(trim((string)($body['selfServiceAction'] ?? '')));
    $convId = trim((string)($body['conversationId'] ?? ''));
    $contextUser = is_array($body['customer'] ?? null) ? $body['customer'] : [];
    $custEmail = trim((string)($contextUser['email'] ?? ''));
    $custId = trim((string)($contextUser['id'] ?? ''));

    if ($custEmail === '' || $custId === '') {
        aiJsonOut(['success' => false, 'error' => 'Please sign in to execute verified account actions.'], 401);
    }
    if ($act === 'resend_order_summary') {
        $ordId = trim((string)($body['orderId'] ?? ''));
        if ($ordId === '') aiJsonOut(['success' => false, 'error' => 'orderId required'], 400);
        $matched = null;
        foreach (['b2c_orders', 'b2b_orders', 'ebook_orders', 'ondc_orders'] as $col) {
            foreach (aiReadList($col) as $o) {
                $id = (string)($o['id'] ?? $o['orderNumber'] ?? $o['ondcOrderId'] ?? '');
                $em = strtolower((string)($o['customerEmail'] ?? $o['email'] ?? $o['buyerEmail'] ?? ''));
                if (strcasecmp($id, $ordId) === 0 && ($em === strtolower($custEmail) || aiIsAdminAuthorized())) {
                    $matched = $o;
                    break 2;
                }
            }
        }
        if (!$matched) aiJsonOut(['success' => false, 'error' => 'Order not found under your account.'], 404);
        $st = $matched['status'] ?? $matched['orderStatus'] ?? 'confirmed';
        $tot = $matched['total'] ?? $matched['grandTotal'] ?? $matched['totalAmount'] ?? '';
        $mail = aiDispatchResendEmail(
            $custEmail,
            "[Order Summary #{$ordId}] Kogniti Minds",
            "<p>Dear Customer, here is your verified Order Summary for <strong>#{$ordId}</strong>:</p><p>Status: <strong>{$st}</strong>" . ($tot ? "<br/>Total: ₹{$tot}" : '') . "</p><p>Download your GST Tax Invoice from My Orders / My Library anytime.</p>",
            'support@kognitiminds.com'
        );
        aiAuditLog($custEmail, 'customer', 'self_service_resend_summary', $ordId, $mail['sent'] ? 'Email dispatched' : ('Attempted: ' . $mail['error']));
        aiJsonOut(['success' => true, 'emailSent' => !empty($mail['sent']), 'message' => $mail['sent'] ? "Verified summary emailed to {$custEmail}." : "Order verified (#{$ordId}: {$st}). Note: " . $mail['error']]);
    }
    aiJsonOut(['success' => false, 'error' => 'Unsupported self-service action'], 400);
}

// Admin: Auto-Sync Live Product Catalog & Policies into AI Knowledge Base
if ($postAction === 'sync_kb') {
    if (!aiIsAdminAuthorized()) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 401);
    $now = gmdate('c');
    $syncedCount = 0;
    aiWithLock('ai_kb_documents', function () use ($now, &$syncedCount) {
        $docs = aiSeedKnowledgeBaseIfNeeded();
        $products = aiReadList('products');
        if (count($products) > 0) {
            $lines = [];
            foreach (array_slice($products, 0, 15) as $p) {
                $lines[] = ($p['name'] ?? 'Product') . ': B2C ₹' . ($p['b2cPrice'] ?? $p['price'] ?? 'N/A') . ', B2B ₹' . ($p['b2bWholesalePrice'] ?? $p['b2cPrice'] ?? 'N/A') . ' (MOQ ' . ($p['b2bMoq'] ?? 10) . '), GST ' . ($p['gstRate'] ?? 18) . '%';
            }
            $catDoc = [
                'id' => 'kb_live_catalog_sync',
                'title' => 'Live Product Catalog & Pricing Snapshot',
                'category' => 'Product Support',
                'content' => implode(' | ', $lines),
                'keywords' => ['product', 'catalog', 'price', 'agroprint', 'wholesale', 'moq', 'gst'],
                'sourceType' => 'catalog',
                'approved' => true,
                'usageCount' => 0,
                'helpfulCount' => 0,
                'createdBy' => 'Auto-Sync',
                'createdAt' => $now,
                'updatedAt' => $now,
            ];
            $docs = array_values(array_filter($docs, function ($d) { return ($d['id'] ?? '') !== 'kb_live_catalog_sync'; }));
            array_unshift($docs, $catDoc);
            $syncedCount++;
        }
        $policies = aiReadCollection('policies', []);
        if (is_array($policies) && count($policies) > 0) {
            foreach ($policies as $k => $pv) {
                $title = is_array($pv) ? ($pv['title'] ?? ucfirst((string)$k)) : ucfirst((string)$k);
                $bodyTxt = is_array($pv) ? substr(strip_tags(json_encode($pv)), 0, 500) : substr(strip_tags((string)$pv), 0, 500);
                if ($bodyTxt === '') continue;
                $pid = 'kb_policy_' . preg_replace('/[^a-z0-9_]/i', '', (string)$k);
                $docs = array_values(array_filter($docs, function ($d) use ($pid) { return ($d['id'] ?? '') !== $pid; }));
                array_unshift($docs, [
                    'id' => $pid,
                    'title' => "Live Website Policy: {$title}",
                    'category' => 'General Customer Support',
                    'content' => $bodyTxt,
                    'keywords' => [strtolower((string)$k), 'policy', 'terms', 'refund', 'shipping', 'privacy'],
                    'sourceType' => 'policy',
                    'approved' => true,
                    'usageCount' => 0,
                    'helpfulCount' => 0,
                    'createdBy' => 'Auto-Sync',
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ]);
                $syncedCount++;
            }
        }
        aiWriteCollection('ai_kb_documents', $docs, false);
    });
    aiAuditLog('Admin', 'admin', 'kb_auto_synced', 'ai_kb_documents', "Synced {$syncedCount} catalog/policy documents");
    aiJsonOut(['success' => true, 'syncedCount' => $syncedCount]);
}

// Auto-Close Inactive Conversation after 10 Minutes of Client Silence
if ($postAction === 'close_inactive') {
    $convId = trim((string)($body['conversationId'] ?? ''));
    $sessionToken = trim((string)($body['sessionToken'] ?? ''));
    if ($convId === '') aiJsonOut(['success' => false, 'error' => 'conversationId is required'], 400);

    $now = gmdate('c');
    $settings = aiGetSettings(false);
    $updatedConv = null;
    $denied = false;

    aiWithLock('ai_conversations', function () use ($convId, $sessionToken, $now, $settings, &$updatedConv, &$denied) {
        $convs = aiReadCollection('ai_conversations', []);
        foreach ($convs as $i => $c) {
            if (($c['conversationId'] ?? '') === $convId) {
                $isOwner = aiIsAdminAuthorized() || $sessionToken === '' || ($c['sessionToken'] ?? '') === $sessionToken;
                if (!$isOwner) { $denied = true; return; }
                if (($c['resolutionState'] ?? '') === 'closed') {
                    $updatedConv = $c;
                    return;
                }
                $lang = $c['detectedLanguage'] ?? 'en';
                $closingText = ($lang === 'hinglish' || $lang === 'hi')
                    ? "Pichle 10 minute se aapke side se koi response nahi mila hai, isliye main is chat ko abhi close kar raha hoon. Aap kabhi bhi niche **New Chat** button par click karke nayi baat shuru kar sakte hain!"
                    : "Since we haven't received a response from you for 10 minutes, I am closing this chat session for now. You are welcome to click **Start New Chat** anytime whenever you need assistance again!";
                $c['messages'][] = [
                    'id' => 'msg_autoclose_' . bin2hex(random_bytes(4)),
                    'role' => 'assistant',
                    'senderName' => $settings['assistantName'] ?? 'KOGNITI AI Support',
                    'content' => $closingText,
                    'askSatisfactionPrompt' => false,
                    'suggestedQuickReplies' => [],
                    'timestamp' => $now,
                ];
                $c['resolutionState'] = 'closed';
                $c['resolvedAt'] = $c['resolvedAt'] ?? $now;
                $c['updatedAt'] = $now;
                $convs[$i] = $c;
                $updatedConv = $c;
                aiWriteCollection('ai_conversations', $convs, false);
                return;
            }
        }
    });

    if ($denied) aiJsonOut(['success' => false, 'error' => 'Unauthorized'], 403);
    if (!$updatedConv) aiJsonOut(['success' => false, 'error' => 'Conversation not found'], 404);
    aiAuditLog($updatedConv['customerEmail'] ?: 'guest', 'system', 'chat_auto_closed_inactivity', $convId, 'Closed after 10 minutes client inactivity');
    aiJsonOut(['success' => true, 'conversation' => $updatedConv]);
}

aiJsonOut(['success' => false, 'error' => 'Unknown action: ' . htmlspecialchars($postAction)], 400);
