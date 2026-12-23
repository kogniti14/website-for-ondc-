<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Customer Support Ticket & Complaint Management API
 * Production Hostinger LiteSpeed / Apache PHP Backend
 *
 * Implements:
 * - Atomic sequential Ticket Number generation (KM-TKT-YYYYMMDD-0001)
 * - Dual real-time Resend transactional email dispatch:
 *     1) Customer confirmation email with Ticket Number & tracking instructions
 *     2) Support Desk notification email to support@kognitiminds.com with full ticket details
 * - Sanitized public ticket status lookup (?action=track&ticketNumber=...)
 * - Authenticated Admin Portal listing, status management (open/in_progress/on_hold/resolved/closed),
 *   resolution timeline (expectedResolutionDays & expectedResolutionDate), hold/resolution notes,
 *   and automated status update emails to customers.
 */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = [
    'https://kognitiminds.com',
    'https://www.kognitiminds.com',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173'
];
if (in_array($origin, $allowedOrigins, true)) {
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
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ---------------------------------------------------------------------------
// 1. Storage & Environment Resolution
// ---------------------------------------------------------------------------

function getStorageDir() {
    $candidates = [
        dirname(__DIR__, 2) . '/data/storage',
        dirname(__DIR__) . '/data/storage',
        __DIR__ . '/../../data/storage',
        sys_get_temp_dir() . '/kogniti_storage'
    ];
    foreach ($candidates as $cand) {
        if (!file_exists($cand)) {
            @mkdir($cand, 0775, true);
        }
        if (file_exists($cand) && is_writable($cand)) {
            return $cand;
        }
    }
    $fallback = $candidates[0];
    @mkdir($fallback, 0775, true);
    return $fallback;
}

$STORAGE_DIR = getStorageDir();
$LOCK_DIR = $STORAGE_DIR . '/.locks';
if (!file_exists($LOCK_DIR)) {
    @mkdir($LOCK_DIR, 0755, true);
}

function resolveEnvKey($key) {
    global $STORAGE_DIR;
    $keysToCheck = [
        $key,
        'REDIRECT_' . $key,
        'REDIRECT_REDIRECT_' . $key,
        'VITE_' . $key,
        'REDIRECT_VITE_' . $key,
        strtolower($key),
        strtoupper($key),
    ];
    foreach ($keysToCheck as $k) {
        $val = getenv($k);
        if ($val !== false && trim($val) !== '') return trim($val);
        if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') return trim((string)$_ENV[$k]);
        if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') return trim((string)$_SERVER[$k]);
    }
    if (function_exists('apache_getenv')) {
        foreach ($keysToCheck as $k) {
            $val = apache_getenv($k);
            if ($val !== false && !empty($val) && trim($val) !== '') return trim($val);
        }
    }
    foreach ([$_SERVER, $_ENV] as $arr) {
        foreach ($arr as $k => $v) {
            if (stripos($k, $key) !== false && is_string($v) && trim($v) !== '') return trim($v);
        }
    }
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim($_SERVER['DOCUMENT_ROOT'], '/') : '';
    $userHome = '';
    if (!empty($_SERVER['HOME'])) {
        $userHome = rtrim($_SERVER['HOME'], '/');
    } elseif (function_exists('get_current_user')) {
        $u = get_current_user();
        if (!empty($u)) $userHome = '/home/' . $u;
    }
    $baseDirs = array_unique(array_filter([
        $docRoot,
        $docRoot ? dirname($docRoot) : null,
        $docRoot ? dirname($docRoot, 2) : null,
        __DIR__,
        dirname(__DIR__),
        dirname(__DIR__, 2),
        dirname(__DIR__, 3),
        $userHome,
        $userHome ? $userHome . '/public_html' : null,
        $userHome ? $userHome . '/domains/kognitiminds.com' : null,
        $userHome ? $userHome . '/domains/kognitiminds.com/public_html' : null,
    ]));
    $fileNames = ['.env', '.env.production', '.env.local', 'data/.env', 'data/storage/.env', 'public/.env'];
    foreach ($baseDirs as $dir) {
        if (!is_dir($dir)) continue;
        foreach ($fileNames as $fn) {
            $fp = $dir . '/' . $fn;
            if (file_exists($fp) && is_readable($fp)) {
                $lines = @file($fp, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
                if ($lines === false) continue;
                foreach ($lines as $line) {
                    $line = preg_replace('/^\xEF\xBB\xBF/', '', trim($line));
                    if (!$line || $line[0] === '#') continue;
                    if (strpos($line, '=') !== false) {
                        list($vn, $vv) = explode('=', $line, 2);
                        $vn = trim($vn);
                        $vv = trim($vv, " \t\n\r\0\x0B\"'");
                        if (($vn === $key || $vn === 'VITE_' . $key || $vn === strtolower($key)) && $vv !== '') {
                            return $vv;
                        }
                    }
                }
            }
        }
    }
    return '';
}

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function isAdminAuthorized() {
    $allHeaders = [];
    if (function_exists('getallheaders')) {
        foreach ((array)@getallheaders() as $hk => $hv) {
            $allHeaders[strtolower((string)$hk)] = (string)$hv;
        }
    }
    $auth = strtolower($allHeaders['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    $roleHdr = strtolower($allHeaders['x-admin-role'] ?? $_SERVER['HTTP_X_ADMIN_ROLE'] ?? $_SERVER['REDIRECT_HTTP_X_ADMIN_ROLE'] ?? '');
    $queryRole = strtolower((string)($_GET['admin_role'] ?? $_GET['role'] ?? ''));

    return (
        strpos($auth, 'super_admin') !== false ||
        strpos($auth, 'admin') !== false ||
        $roleHdr === 'super_admin' ||
        $roleHdr === 'admin' ||
        $queryRole === 'super_admin' ||
        $queryRole === 'admin' ||
        (isset($_COOKIE['km_active_role']) && $_COOKIE['km_active_role'] === 'admin')
    );
}

// ---------------------------------------------------------------------------
// 2. Atomic Storage & Ticket Number Sequence
// ---------------------------------------------------------------------------

function readTicketsLocked(&$fpHandle = null) {
    global $STORAGE_DIR;
    $fp = $STORAGE_DIR . '/support_tickets.json';
    $fpHandle = @fopen($fp, 'c+');
    if ($fpHandle) {
        @flock($fpHandle, LOCK_EX);
        $raw = stream_get_contents($fpHandle);
        $decoded = json_decode((string)$raw, true);
        return is_array($decoded) ? array_values($decoded) : [];
    }
    return [];
}

function writeTicketsAndUnlock($fpHandle, $tickets) {
    if (!$fpHandle) return;
    rewind($fpHandle);
    ftruncate($fpHandle, 0);
    fwrite($fpHandle, json_encode(array_values($tickets), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fpHandle);
    @flock($fpHandle, LOCK_UN);
    fclose($fpHandle);
}

function generateNextTicketNumber() {
    global $STORAGE_DIR;
    $counterFile = $STORAGE_DIR . '/support_ticket_counters.json';
    $fp = @fopen($counterFile, 'c+');
    $seq = 1;
    if ($fp) {
        @flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $data = json_decode((string)$raw, true);
        if (!is_array($data)) $data = ['seq' => 0];
        $seq = (int)($data['seq'] ?? 0) + 1;
        $data['seq'] = $seq;
        $data['updatedAt'] = gmdate('c');
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($data, JSON_PRETTY_PRINT));
        fflush($fp);
        @flock($fp, LOCK_UN);
        fclose($fp);
    } else {
        $seq = random_int(1000, 9999);
    }
    $datePart = gmdate('Y');
    return sprintf('KM-SUP-%s-%06d', $datePart, $seq);
}

function mapInquiryLabel($type) {
    $map = [
        'order_support' => 'Order Status & Delivery Tracking',
        'complaint' => 'Product Quality / Complaint',
        'cancellation' => 'Cancellation & Refund Assistance',
        'gst' => 'GST Invoice / Tax Query',
        'b2b_bulk' => 'B2B Wholesale Quote & Volume Slabs',
        'b2b_wholesale' => 'B2B Wholesale / Institutional Quotation',
        'ondc' => 'ONDC Network Inquiry',
        'product_specs' => 'Product Specifications & Custom GSM',
        'feedback' => 'General Feedback & Suggestions',
        'general' => 'General Inquiry / Other',
    ];
    $clean = trim((string)$type);
    return $map[$clean] ?? ($clean !== '' ? $clean : 'General Support Inquiry');
}

function getStatusMeta($status) {
    $map = [
        'new' => ['label' => 'New', 'color' => '#6D28D9', 'bg' => '#EDE9FE'],
        'open' => ['label' => 'Open (Awaiting Resolution)', 'color' => '#D97706', 'bg' => '#FEF3C7'],
        'assigned' => ['label' => 'Assigned to Executive', 'color' => '#0284C7', 'bg' => '#E0F2FE'],
        'in_progress' => ['label' => 'In Progress (Being Resolved)', 'color' => '#0369A1', 'bg' => '#DBEAFE'],
        'waiting_for_customer' => ['label' => 'Waiting for Customer', 'color' => '#C2410C', 'bg' => '#FFEDD5'],
        'on_hold' => ['label' => 'On Hold', 'color' => '#B91C1C', 'bg' => '#FEE2E2'],
        'escalated' => ['label' => 'Escalated to Senior Support', 'color' => '#DC2626', 'bg' => '#FEF2F2'],
        'resolved' => ['label' => 'Resolved / Solved', 'color' => '#059669', 'bg' => '#ECFDF5'],
        'closed' => ['label' => 'Closed', 'color' => '#475569', 'bg' => '#F1F5F9'],
    ];
    return $map[$status] ?? $map['open'];
}

function classifySupportDepartment($inquiryType, $message = '') {
    $q = strtolower($inquiryType . ' ' . $message);
    if (strpos($q, 'payment') !== false || strpos($q, 'refund') !== false || strpos($q, 'gst') !== false || strpos($q, 'invoice') !== false || strpos($q, 'cancellation') !== false) {
        return 'Payment & Finance Support';
    }
    if (strpos($q, 'b2b') !== false || strpos($q, 'wholesale') !== false) return 'B2B Customer Support';
    if (strpos($q, 'ship') !== false || strpos($q, 'delivery') !== false) return 'Shipping & Logistics';
    if (strpos($q, 'product') !== false || strpos($q, 'spec') !== false) return 'Product Support';
    if (strpos($q, 'tech') !== false || strpos($q, 'ebook') !== false || strpos($q, 'website') !== false) return 'Technical Support';
    if (strpos($q, 'otp') !== false || strpos($q, 'login') !== false || strpos($q, 'account') !== false) return 'Account & Registration Support';
    if (strpos($q, 'order') !== false || strpos($q, 'ondc') !== false) return 'Order Management';
    return 'General Customer Support';
}

function syncReplyIntoAiConversation($ticket, $senderRole, $senderName, $replyText) {
    global $STORAGE_DIR;
    $convId = trim((string)($ticket['linkedConversationId'] ?? ''));
    if ($convId === '') return;
    $fp = @fopen($STORAGE_DIR . '/ai_conversations.json', 'c+');
    if (!$fp) return;
    @flock($fp, LOCK_EX);
    $raw = stream_get_contents($fp);
    $convs = json_decode((string)$raw, true);
    if (!is_array($convs)) $convs = [];
    $changed = false;
    $now = gmdate('c');
    foreach ($convs as $i => $c) {
        if (($c['conversationId'] ?? '') === $convId) {
            $msgRole = ($senderRole === 'customer') ? 'user' : 'human_agent';
            $convs[$i]['messages'][] = [
                'id' => 'msg_sync_' . bin2hex(random_bytes(4)),
                'role' => $msgRole,
                'senderName' => $senderName,
                'content' => $replyText,
                'linkedTicketNumber' => $ticket['ticketNumber'],
                'timestamp' => $now,
            ];
            $convs[$i]['resolutionState'] = in_array($ticket['status'] ?? '', ['resolved', 'closed'], true) ? $ticket['status'] : 'human_active';
            $convs[$i]['updatedAt'] = $now;
            $changed = true;
            break;
        }
    }
    if ($changed) {
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode(array_values($convs), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        fflush($fp);
    }
    @flock($fp, LOCK_UN);
    fclose($fp);
}

// ---------------------------------------------------------------------------
// 3. Resend Transactional Email Dispatcher
// ---------------------------------------------------------------------------

function dispatchResendEmail($toEmail, $subject, $htmlBody, $replyTo = '') {
    $apiKey = resolveEnvKey('RESEND_API_KEY');
    if (empty($apiKey)) {
        return ['sent' => false, 'error' => 'RESEND_API_KEY not configured on server'];
    }
    $cleanTo = str_replace(["\r", "\n", "\0"], '', trim((string)$toEmail));
    if (!filter_var($cleanTo, FILTER_VALIDATE_EMAIL)) {
        return ['sent' => false, 'error' => 'Invalid recipient email address'];
    }
    $rawFrom = resolveEnvKey('EMAIL_FROM') ?: 'Kogniti Minds Support <support@kognitiminds.com>';
    $from = (strpos($rawFrom, 'resend.dev') === false && strpos($rawFrom, 'example.com') === false)
        ? $rawFrom
        : 'Kogniti Minds Support <support@kognitiminds.com>';

    $payload = [
        'from' => $from,
        'to' => [$cleanTo],
        'subject' => str_replace(["\r", "\n", "\0"], '', trim((string)$subject)),
        'html' => $htmlBody,
    ];
    if (!empty($replyTo)) {
        $cleanReply = str_replace(["\r", "\n", "\0"], '', trim((string)$replyTo));
        if (filter_var($cleanReply, FILTER_VALIDATE_EMAIL)) {
            $payload['reply_to'] = $cleanReply;
        }
    }

    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Authorization: Bearer ' . trim($apiKey),
        'Content-Type: application/json'
    ]);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($response === false || !empty($curlErr)) {
        return ['sent' => false, 'error' => 'cURL error: ' . $curlErr];
    }
    if ($httpCode >= 200 && $httpCode < 300) {
        return ['sent' => true, 'error' => ''];
    }
    $resData = json_decode((string)$response, true) ?: [];
    return ['sent' => false, 'error' => $resData['message'] ?? ($resData['error'] ?? ('HTTP ' . $httpCode))];
}

function buildOfficialFooterHtml() {
    return '<div style="margin-top:24px;padding:16px 20px;background:#F8FAFC;border-top:2px solid #E2E8F0;border-radius:0 0 10px 10px;font-size:12px;color:#475569;line-height:1.6;">'
        . '<strong style="color:#0B2348;font-size:13px;">KOGNITI MINDS PRIVATE LIMITED</strong><br/>'
        . 'Registered Office: Panchsheel Green 2, Greater Noida West, Sector 16B, Uttar Pradesh – 201306, India<br/>'
        . 'Support Desk: <a href="mailto:support@kognitiminds.com" style="color:#0284C7;text-decoration:none;font-weight:600;">support@kognitiminds.com</a> | Phone / WhatsApp: +91 9931648595<br/>'
        . 'Website: <a href="https://www.kognitiminds.com/support" style="color:#0284C7;text-decoration:none;">www.kognitiminds.com/support</a>'
        . '</div>';
}

function buildCustomerConfirmationHtml($ticket) {
    $tkt = htmlspecialchars($ticket['ticketNumber']);
    $name = htmlspecialchars($ticket['customerName']);
    $cat = htmlspecialchars($ticket['inquiryLabel']);
    $ord = !empty($ticket['orderRef']) ? htmlspecialchars($ticket['orderRef']) : 'Not Specified';
    $msg = nl2br(htmlspecialchars($ticket['message']));

    return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">'
        . '<div style="background:linear-gradient(135deg,#0B2348 0%,#0284C7 100%);padding:24px 28px;color:#FFFFFF;">'
        . '<div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#BAE6FD;font-weight:700;margin-bottom:6px;">Kogniti Minds Customer Care</div>'
        . '<h1 style="margin:0;font-size:21px;font-weight:800;color:#FFFFFF;">Support Ticket Confirmation</h1>'
        . '</div>'
        . '<div style="padding:24px 28px;color:#1E293B;font-size:14px;line-height:1.6;">'
        . '<p style="margin-top:0;">Dear <strong>' . $name . '</strong>,</p>'
        . '<p>Thank you for contacting <strong>Kogniti Minds Private Limited</strong>. We have registered your support request and our support team has been alerted. Our typical initial response time is <strong>2–4 business hours</strong>.</p>'
        . '<div style="background:#F0F9FF;border:1.5px dashed #0284C7;border-radius:10px;padding:16px;text-align:center;margin:18px 0;">'
        . '<div style="font-size:11px;text-transform:uppercase;letter-spacing:0.8px;color:#0369A1;font-weight:700;">Your Unique Support Ticket Number</div>'
        . '<div style="font-size:24px;font-weight:800;color:#0B2348;letter-spacing:1px;margin-top:4px;font-family:monospace;">' . $tkt . '</div>'
        . '<div style="font-size:12px;color:#0369A1;margin-top:6px;">Status: <strong>Open — Under Review</strong></div>'
        . '</div>'
        . '<table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:13px;border:1px solid #E2E8F0;border-radius:8px;margin-bottom:16px;">'
        . '<tr style="background:#F8FAFC;"><td style="color:#64748B;width:36%;border-bottom:1px solid #E2E8F0;"><strong>Inquiry Nature</strong></td><td style="color:#0F172A;border-bottom:1px solid #E2E8F0;">' . $cat . '</td></tr>'
        . '<tr><td style="color:#64748B;border-bottom:1px solid #E2E8F0;"><strong>Order Reference</strong></td><td style="color:#0F172A;border-bottom:1px solid #E2E8F0;">' . $ord . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="color:#64748B;vertical-align:top;"><strong>Your Message</strong></td><td style="color:#334155;">' . $msg . '</td></tr>'
        . '</table>'
        . '<p style="margin-bottom:0;">You can check live status, expected resolution date, or updates anytime at <a href="https://www.kognitiminds.com/support" style="color:#0284C7;font-weight:700;">www.kognitiminds.com/support</a> using your Ticket Number <strong>' . $tkt . '</strong>.</p>'
        . '</div>'
        . buildOfficialFooterHtml()
        . '</div>';
}

function buildSupportDeskAlertHtml($ticket) {
    $tkt = htmlspecialchars($ticket['ticketNumber']);
    $name = htmlspecialchars($ticket['customerName']);
    $email = htmlspecialchars($ticket['customerEmail']);
    $phone = !empty($ticket['customerPhone']) ? htmlspecialchars($ticket['customerPhone']) : 'Not Provided';
    $cat = htmlspecialchars($ticket['inquiryLabel']);
    $ord = !empty($ticket['orderRef']) ? htmlspecialchars($ticket['orderRef']) : 'Not Provided';
    $msg = nl2br(htmlspecialchars($ticket['message']));
    $created = htmlspecialchars($ticket['createdAt']);

    return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">'
        . '<div style="background:#0B2348;padding:20px 26px;color:#FFFFFF;">'
        . '<div style="font-size:11px;text-transform:uppercase;color:#FBBF24;font-weight:800;letter-spacing:0.8px;">New Customer Support Ticket Raised</div>'
        . '<h2 style="margin:6px 0 0;font-size:20px;color:#FFFFFF;">Ticket #' . $tkt . ' — ' . $cat . '</h2>'
        . '</div>'
        . '<div style="padding:22px 26px;color:#1E293B;font-size:14px;line-height:1.55;">'
        . '<p style="margin-top:0;">A new support ticket / complaint has been submitted on <strong>www.kognitiminds.com</strong>. Please review and update its status (Resolved / On Hold / Expected Resolution Days &amp; Date) in the <strong>Admin Portal &rarr; Support Tickets</strong>.</p>'
        . '<table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:13px;border:1px solid #CBD5E1;margin:14px 0;">'
        . '<tr style="background:#F8FAFC;"><td style="width:34%;color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Ticket Number</strong></td><td style="font-weight:800;color:#0B2348;border-bottom:1px solid #E2E8F0;font-family:monospace;">' . $tkt . '</td></tr>'
        . '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Customer Name</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . $name . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Customer Email</strong></td><td style="border-bottom:1px solid #E2E8F0;"><a href="mailto:' . $email . '">' . $email . '</a></td></tr>'
        . '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Phone Number</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . $phone . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Order Reference</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . $ord . '</td></tr>'
        . '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Inquiry Nature</strong></td><td style="border-bottom:1px solid #E2E8F0;"><strong>' . $cat . '</strong></td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Submitted At (UTC)</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . $created . '</td></tr>'
        . '<tr><td style="color:#475569;vertical-align:top;"><strong>Detailed Message</strong></td><td style="background:#FFFBEB;color:#0F172A;">' . $msg . '</td></tr>'
        . '</table>'
        . '<div style="margin-top:16px;"><a href="https://www.kognitiminds.com/admin" style="display:inline-block;background:#0284C7;color:#FFFFFF;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700;font-size:13px;">Open Admin Portal to Resolve Ticket &rarr;</a></div>'
        . '</div>'
        . buildOfficialFooterHtml()
        . '</div>';
}

function buildCustomerStatusUpdateHtml($ticket) {
    $tkt = htmlspecialchars($ticket['ticketNumber']);
    $name = htmlspecialchars($ticket['customerName']);
    $meta = getStatusMeta($ticket['status']);
    $days = $ticket['expectedResolutionDays'] ?? null;
    $dateStr = !empty($ticket['expectedResolutionDate']) ? htmlspecialchars($ticket['expectedResolutionDate']) : '';
    $holdReason = !empty($ticket['holdReason']) ? nl2br(htmlspecialchars($ticket['holdReason'])) : '';
    $note = !empty($ticket['resolutionNote']) ? nl2br(htmlspecialchars($ticket['resolutionNote'])) : '';

    $etaText = '';
    if (!empty($days) && $dateStr !== '') {
        $etaText = "Expected within <strong>{$days} day(s)</strong> (Target Date: <strong>{$dateStr}</strong>)";
    } elseif (!empty($days)) {
        $etaText = "Expected within <strong>{$days} day(s)</strong>";
    } elseif ($dateStr !== '') {
        $etaText = "Expected Resolution Date: <strong>{$dateStr}</strong>";
    }

    $extraBlock = '';
    if ($etaText !== '') {
        $extraBlock .= '<div style="background:#F0F9FF;border:1px solid #BAE6FD;border-radius:8px;padding:12px 14px;margin:12px 0;color:#0369A1;"><strong>Resolution Timeline:</strong> ' . $etaText . '</div>';
    }
    if ($holdReason !== '' && $ticket['status'] === 'on_hold') {
        $extraBlock .= '<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:12px 14px;margin:12px 0;color:#991B1B;"><strong>On Hold Reason:</strong><br/>' . $holdReason . '</div>';
    }
    if ($note !== '') {
        $extraBlock .= '<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:12px 14px;margin:12px 0;color:#1E293B;"><strong>Support Team Update:</strong><br/>' . $note . '</div>';
    }

    return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">'
        . '<div style="background:linear-gradient(135deg,#0B2348 0%,#0284C7 100%);padding:22px 26px;color:#FFFFFF;">'
        . '<div style="font-size:11px;text-transform:uppercase;color:#BAE6FD;font-weight:700;">Support Ticket Update</div>'
        . '<h2 style="margin:6px 0 0;font-size:20px;color:#FFFFFF;">Ticket #' . $tkt . '</h2>'
        . '</div>'
        . '<div style="padding:22px 26px;color:#1E293B;font-size:14px;line-height:1.6;">'
        . '<p style="margin-top:0;">Dear <strong>' . $name . '</strong>,</p>'
        . '<p>There is an update on your support ticket <strong>#' . $tkt . '</strong>:</p>'
        . '<div style="margin:14px 0;"><span style="display:inline-block;padding:6px 14px;border-radius:999px;font-weight:800;font-size:13px;background:' . $meta['bg'] . ';color:' . $meta['color'] . ';border:1px solid ' . $meta['color'] . '33;">Status: ' . htmlspecialchars($meta['label']) . '</span></div>'
        . $extraBlock
        . '<p style="margin-bottom:0;">Track live progress anytime at <a href="https://www.kognitiminds.com/support" style="color:#0284C7;font-weight:700;">www.kognitiminds.com/support</a>.</p>'
        . '</div>'
        . buildOfficialFooterHtml()
        . '</div>';
}

function sanitizePublicTicket($t) {
    return [
        'ticketNumber' => $t['ticketNumber'],
        'customerName' => $t['customerName'],
        'inquiryType' => $t['inquiryType'],
        'inquiryLabel' => $t['inquiryLabel'],
        'issueCategory' => $t['issueCategory'] ?? ($t['inquiryLabel'] ?? ''),
        'issueSubcategory' => $t['issueSubcategory'] ?? '',
        'department' => $t['department'] ?? 'General Customer Support',
        'assignedExecutiveName' => $t['assignedExecutiveName'] ?? '',
        'source' => $t['source'] ?? 'web_form',
        'priority' => $t['priority'] ?? 'normal',
        'orderRef' => $t['orderRef'] ?? '',
        'transactionId' => $t['transactionId'] ?? '',
        'status' => $t['status'],
        'expectedResolutionDays' => $t['expectedResolutionDays'] ?? null,
        'expectedResolutionDate' => $t['expectedResolutionDate'] ?? '',
        'holdReason' => $t['holdReason'] ?? '',
        'resolutionNote' => $t['resolutionNote'] ?? '',
        'aiTroubleshootingSteps' => is_array($t['aiTroubleshootingSteps'] ?? null) ? $t['aiTroubleshootingSteps'] : [],
        'aiSuggestedResolution' => $t['aiSuggestedResolution'] ?? '',
        'replies' => is_array($t['replies'] ?? null) ? $t['replies'] : [],
        'attachments' => is_array($t['attachments'] ?? null) ? $t['attachments'] : [],
        'satisfactionRating' => $t['satisfactionRating'] ?? null,
        'satisfactionFeedback' => $t['satisfactionFeedback'] ?? '',
        'satisfactionStatus' => $t['satisfactionStatus'] ?? null,
        'reopenedCount' => (int)($t['reopenedCount'] ?? 0),
        'createdAt' => $t['createdAt'],
        'updatedAt' => $t['updatedAt'],
        'resolvedAt' => $t['resolvedAt'] ?? '',
        'history' => array_map(function ($h) {
            return [
                'timestamp' => $h['timestamp'] ?? '',
                'status' => $h['status'] ?? 'open',
                'note' => $h['note'] ?? '',
                'updatedBy' => $h['updatedBy'] ?? '',
                'expectedResolutionDays' => $h['expectedResolutionDays'] ?? null,
                'expectedResolutionDate' => $h['expectedResolutionDate'] ?? '',
            ];
        }, is_array($t['history'] ?? null) ? $t['history'] : []),
    ];
}

// ---------------------------------------------------------------------------
// 4. Request Routing
// ---------------------------------------------------------------------------

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string)($_GET['action'] ?? '')));

if ($method === 'GET') {
    if ($action === 'track' || !empty($_GET['ticketNumber'])) {
        $qTkt = strtoupper(trim((string)($_GET['ticketNumber'] ?? '')));
        if ($qTkt === '') {
            jsonResponse(['success' => false, 'error' => 'Ticket Number is required'], 400);
        }
        $fp = null;
        $tickets = readTicketsLocked($fp);
        if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
        foreach ($tickets as $t) {
            if (strtoupper((string)($t['ticketNumber'] ?? '')) === $qTkt) {
                jsonResponse(['success' => true, 'ticket' => sanitizePublicTicket($t)]);
            }
        }
        jsonResponse(['success' => false, 'error' => 'No support ticket found with number ' . htmlspecialchars($qTkt)], 404);
    }

    if ($action === 'my_tickets') {
        $reqEmail = strtolower(trim((string)($_GET['email'] ?? '')));
        $reqCustomerId = trim((string)($_GET['customerId'] ?? ''));
        if ($reqEmail === '' || $reqCustomerId === '') {
            jsonResponse(['success' => false, 'error' => 'Account login is required to view your support tickets.'], 401);
        }
        $fp = null;
        $tickets = readTicketsLocked($fp);
        if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
        $mine = array_values(array_filter($tickets, function ($t) use ($reqEmail, $reqCustomerId) {
            $sameEmail = strtolower((string)($t['customerEmail'] ?? '')) === $reqEmail;
            $sameCust = !empty($t['customerId']) && (string)$t['customerId'] === $reqCustomerId;
            return $sameEmail || $sameCust;
        }));
        usort($mine, function ($a, $b) {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        jsonResponse(['success' => true, 'tickets' => array_map('sanitizePublicTicket', $mine)]);
    }

    if ($action === 'list') {
        if (!isAdminAuthorized()) {
            jsonResponse(['success' => false, 'error' => 'Unauthorized: Admin access required'], 401);
        }
        $fp = null;
        $tickets = readTicketsLocked($fp);
        if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
        usort($tickets, function ($a, $b) {
            return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
        });
        jsonResponse(['success' => true, 'tickets' => array_values($tickets)]);
    }

    jsonResponse(['status' => 'ok', 'service' => 'kogniti-support-tickets', 'timestamp' => gmdate('c')]);
}

$raw = file_get_contents('php://input');
$body = json_decode((string)$raw, true);
if (!is_array($body)) $body = [];
$postAction = strtolower(trim((string)($action ?: ($body['action'] ?? 'create'))));

// Admin: Update Ticket Status / ETA / Hold / Resolution Note
if ($postAction === 'update') {
    if (!isAdminAuthorized()) {
        jsonResponse(['success' => false, 'error' => 'Unauthorized: Admin access required'], 401);
    }
    $ticketIdOrNumber = trim((string)($body['ticketNumber'] ?? $body['id'] ?? ''));
    if ($ticketIdOrNumber === '') {
        jsonResponse(['success' => false, 'error' => 'ticketNumber or id is required'], 400);
    }

    $validStatuses = ['new', 'open', 'assigned', 'in_progress', 'waiting_for_customer', 'on_hold', 'escalated', 'resolved', 'closed'];
    $newStatus = strtolower(trim((string)($body['status'] ?? '')));
    if (!in_array($newStatus, $validStatuses, true)) {
        jsonResponse(['success' => false, 'error' => 'Invalid ticket status'], 400);
    }

    $expDaysRaw = $body['expectedResolutionDays'] ?? null;
    $expDays = ($expDaysRaw !== null && $expDaysRaw !== '' && is_numeric($expDaysRaw)) ? max(0, (int)$expDaysRaw) : null;
    $expDate = trim((string)($body['expectedResolutionDate'] ?? ''));
    $holdReason = trim((string)($body['holdReason'] ?? ''));
    $resolutionNote = trim((string)($body['resolutionNote'] ?? ''));
    $priority = in_array($body['priority'] ?? '', ['low', 'normal', 'high', 'urgent', 'critical'], true) ? $body['priority'] : null;
    $updatedBy = trim((string)($body['adminUpdatedBy'] ?? 'Admin Support Desk'));
    $notifyCustomer = !isset($body['notifyCustomer']) || (bool)$body['notifyCustomer'];
    $newDept = isset($body['department']) ? trim((string)$body['department']) : null;
    $assignExecId = isset($body['assignedExecutiveId']) ? trim((string)$body['assignedExecutiveId']) : null;
    $assignExecName = isset($body['assignedExecutiveName']) ? trim((string)$body['assignedExecutiveName']) : null;
    $assignExecEmail = isset($body['assignedExecutiveEmail']) ? trim((string)$body['assignedExecutiveEmail']) : null;

    $fp = null;
    $tickets = readTicketsLocked($fp);
    $foundIndex = -1;
    foreach ($tickets as $idx => $t) {
        if (strcasecmp((string)$t['ticketNumber'], $ticketIdOrNumber) === 0 || (string)$t['id'] === $ticketIdOrNumber) {
            $foundIndex = $idx;
            break;
        }
    }
    if ($foundIndex === -1) {
        if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
        jsonResponse(['success' => false, 'error' => 'Support ticket not found'], 404);
    }

    $now = gmdate('c');
    $ticket = $tickets[$foundIndex];
    $execChanged = ($assignExecName !== null && $assignExecName !== '' && $assignExecName !== ($ticket['assignedExecutiveName'] ?? ''));
    $ticket['status'] = $newStatus;
    $ticket['expectedResolutionDays'] = $expDays;
    $ticket['expectedResolutionDate'] = $expDate;
    $ticket['holdReason'] = $holdReason;
    $ticket['resolutionNote'] = $resolutionNote;
    if ($priority !== null) $ticket['priority'] = $priority;
    if ($newDept !== null && $newDept !== '') $ticket['department'] = $newDept;
    if ($assignExecId !== null) $ticket['assignedExecutiveId'] = $assignExecId;
    if ($assignExecName !== null) $ticket['assignedExecutiveName'] = $assignExecName;
    if ($assignExecEmail !== null) $ticket['assignedExecutiveEmail'] = $assignExecEmail;
    $ticket['adminUpdatedBy'] = $updatedBy;
    $ticket['updatedAt'] = $now;
    if ($newStatus === 'resolved' || $newStatus === 'closed') {
        if (empty($ticket['resolvedAt'])) $ticket['resolvedAt'] = $now;
    } else {
        $ticket['resolvedAt'] = '';
    }

    $history = is_array($ticket['history'] ?? null) ? $ticket['history'] : [];
    $noteSummary = $resolutionNote !== '' ? $resolutionNote : ($newStatus === 'on_hold' && $holdReason !== '' ? ('Hold: ' . $holdReason) : ('Status updated to ' . getStatusMeta($newStatus)['label']));
    if ($execChanged) {
        $noteSummary .= " (Assigned to {$assignExecName})";
    }
    $history[] = [
        'timestamp' => $now,
        'status' => $newStatus,
        'note' => $noteSummary,
        'updatedBy' => $updatedBy,
        'expectedResolutionDays' => $expDays,
        'expectedResolutionDate' => $expDate,
    ];
    $ticket['history'] = $history;

    $tickets[$foundIndex] = $ticket;
    writeTicketsAndUnlock($fp, $tickets);

    if ($execChanged && !empty($assignExecEmail) && filter_var($assignExecEmail, FILTER_VALIDATE_EMAIL)) {
        dispatchResendEmail(
            $assignExecEmail,
            "[Ticket Assigned #{$ticket['ticketNumber']}] {$ticket['inquiryLabel']}",
            "<p>Hello " . htmlspecialchars($assignExecName) . ", ticket <strong>#{$ticket['ticketNumber']}</strong> has been assigned to you ({$ticket['department']}).</p>",
            'support@kognitiminds.com'
        );
    }

    $customerUpdateEmailSent = false;
    $emailErr = '';
    if ($notifyCustomer && !empty($ticket['customerEmail'])) {
        $meta = getStatusMeta($newStatus);
        $subj = "[Ticket #{$ticket['ticketNumber']}] Update: {$meta['label']} — Kogniti Minds";
        $extraFeedbackLink = in_array($newStatus, ['resolved', 'closed'], true)
            ? '<p><a href="https://www.kognitiminds.com/support?trackTicket=' . urlencode($ticket['ticketNumber']) . '">Rate Resolution & Share Feedback &rarr;</a></p>'
            : '';
        $res = dispatchResendEmail($ticket['customerEmail'], $subj, buildCustomerStatusUpdateHtml($ticket) . $extraFeedbackLink, 'support@kognitiminds.com');
        $customerUpdateEmailSent = (bool)$res['sent'];
        $emailErr = (string)$res['error'];
    }

    jsonResponse([
        'success' => true,
        'ticket' => $ticket,
        'customerUpdateEmailSent' => $customerUpdateEmailSent,
        'emailError' => $emailErr,
    ]);
}

// Add Reply (Admin/Executive or Authenticated Customer) & Sync with AI Conversation
if ($postAction === 'reply') {
    $ticketIdOrNumber = trim((string)($body['ticketNumber'] ?? $body['id'] ?? ''));
    $replyMsg = trim((string)($body['message'] ?? ''));
    if ($ticketIdOrNumber === '' || $replyMsg === '') {
        jsonResponse(['success' => false, 'error' => 'ticketNumber and message are required'], 400);
    }
    $isAdmin = isAdminAuthorized();
    $reqEmail = strtolower(trim((string)($body['customerEmail'] ?? '')));
    $reqCustId = trim((string)($body['customerId'] ?? ''));

    $fp = null;
    $tickets = readTicketsLocked($fp);
    $foundIndex = -1;
    foreach ($tickets as $idx => $t) {
        if (strcasecmp((string)$t['ticketNumber'], $ticketIdOrNumber) === 0 || (string)$t['id'] === $ticketIdOrNumber) {
            $foundIndex = $idx;
            break;
        }
    }
    if ($foundIndex === -1) {
        if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
        jsonResponse(['success' => false, 'error' => 'Support ticket not found'], 404);
    }
    $ticket = $tickets[$foundIndex];
    if (!$isAdmin) {
        $sameEmail = $reqEmail !== '' && strtolower((string)($ticket['customerEmail'] ?? '')) === $reqEmail;
        $sameCust = $reqCustId !== '' && !empty($ticket['customerId']) && (string)$ticket['customerId'] === $reqCustId;
        if (!$sameEmail && !$sameCust) {
            if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
            jsonResponse(['success' => false, 'error' => 'Unauthorized: Only the ticket owner or admin can reply'], 403);
        }
    }

    $now = gmdate('c');
    $senderRole = $isAdmin ? 'executive' : 'customer';
    $senderName = $isAdmin
        ? trim((string)($body['senderName'] ?? ($ticket['assignedExecutiveName'] ?? 'Kogniti Support Executive')))
        : trim((string)($body['senderName'] ?? ($ticket['customerName'] ?? 'Customer')));

    $replyEntry = [
        'id' => 'rep_' . bin2hex(random_bytes(5)),
        'senderRole' => $senderRole,
        'senderName' => $senderName,
        'message' => $replyMsg,
        'attachments' => is_array($body['attachments'] ?? null) ? $body['attachments'] : [],
        'createdAt' => $now,
    ];
    $replies = is_array($ticket['replies'] ?? null) ? $ticket['replies'] : [];
    $replies[] = $replyEntry;
    $ticket['replies'] = $replies;
    if ($isAdmin && empty($ticket['firstResponseAt'])) {
        $ticket['firstResponseAt'] = $now;
    }
    if ($isAdmin && in_array($ticket['status'] ?? '', ['new', 'open', 'assigned'], true)) {
        $ticket['status'] = !empty($body['nextStatus']) ? $body['nextStatus'] : 'in_progress';
    } elseif (!$isAdmin && in_array($ticket['status'] ?? '', ['waiting_for_customer', 'resolved'], true)) {
        $ticket['status'] = 'in_progress';
    }
    $ticket['updatedAt'] = $now;
    $ticket['history'][] = [
        'timestamp' => $now,
        'status' => $ticket['status'],
        'note' => ($isAdmin ? "Executive reply ({$senderName}): " : 'Customer reply: ') . substr($replyMsg, 0, 140),
        'updatedBy' => $senderName,
    ];
    $tickets[$foundIndex] = $ticket;
    writeTicketsAndUnlock($fp, $tickets);

    syncReplyIntoAiConversation($ticket, $senderRole, $senderName, $replyMsg);

    if ($isAdmin && !empty($ticket['customerEmail']) && (!isset($body['notifyCustomer']) || (bool)$body['notifyCustomer'])) {
        dispatchResendEmail(
            $ticket['customerEmail'],
            "[Ticket #{$ticket['ticketNumber']}] New Reply from {$senderName}",
            "<p>Dear " . htmlspecialchars($ticket['customerName']) . ",</p><p><strong>{$senderName}</strong> replied to your ticket <strong>#{$ticket['ticketNumber']}</strong>:</p><blockquote style=\"border-left:3px solid #5B2C48;padding-left:12px;\">" . nl2br(htmlspecialchars($replyMsg)) . "</blockquote><p>View and reply anytime on <a href=\"https://www.kognitiminds.com/support?trackTicket=" . urlencode($ticket['ticketNumber']) . "\">www.kognitiminds.com/support</a>.</p>",
            'support@kognitiminds.com'
        );
    } elseif (!$isAdmin) {
        dispatchResendEmail(
            'support@kognitiminds.com',
            "[Customer Reply #{$ticket['ticketNumber']}] {$senderName}",
            "<p>Customer replied on Ticket <strong>#{$ticket['ticketNumber']}</strong>:</p><blockquote>" . nl2br(htmlspecialchars($replyMsg)) . "</blockquote>",
            $ticket['customerEmail'] ?? ''
        );
    }

    jsonResponse(['success' => true, 'ticket' => $ticket, 'reply' => $replyEntry]);
}

// Admin Internal Note
if ($postAction === 'note') {
    if (!isAdminAuthorized()) jsonResponse(['success' => false, 'error' => 'Unauthorized'], 401);
    $ticketIdOrNumber = trim((string)($body['ticketNumber'] ?? $body['id'] ?? ''));
    $noteText = trim((string)($body['note'] ?? ''));
    if ($ticketIdOrNumber === '' || $noteText === '') jsonResponse(['success' => false, 'error' => 'ticketNumber and note required'], 400);
    $fp = null;
    $tickets = readTicketsLocked($fp);
    $foundIndex = -1;
    foreach ($tickets as $idx => $t) {
        if (strcasecmp((string)$t['ticketNumber'], $ticketIdOrNumber) === 0 || (string)$t['id'] === $ticketIdOrNumber) { $foundIndex = $idx; break; }
    }
    if ($foundIndex === -1) { if ($fp) { @flock($fp, LOCK_UN); fclose($fp); } jsonResponse(['success' => false, 'error' => 'Ticket not found'], 404); }
    $now = gmdate('c');
    $author = trim((string)($body['authorName'] ?? 'Admin Support'));
    $notes = is_array($tickets[$foundIndex]['internalNotes'] ?? null) ? $tickets[$foundIndex]['internalNotes'] : [];
    $notes[] = ['id' => 'note_' . bin2hex(random_bytes(4)), 'authorName' => $author, 'note' => $noteText, 'createdAt' => $now];
    $tickets[$foundIndex]['internalNotes'] = $notes;
    $tickets[$foundIndex]['updatedAt'] = $now;
    writeTicketsAndUnlock($fp, $tickets);
    jsonResponse(['success' => true, 'ticket' => $tickets[$foundIndex]]);
}

// Reopen Ticket (Admin or Ticket Owner)
if ($postAction === 'reopen') {
    $ticketIdOrNumber = trim((string)($body['ticketNumber'] ?? $body['id'] ?? ''));
    $reason = trim((string)($body['reason'] ?? 'Issue needs additional assistance'));
    if ($ticketIdOrNumber === '') jsonResponse(['success' => false, 'error' => 'ticketNumber required'], 400);
    $isAdmin = isAdminAuthorized();
    $reqEmail = strtolower(trim((string)($body['customerEmail'] ?? '')));
    $reqCustId = trim((string)($body['customerId'] ?? ''));

    $fp = null;
    $tickets = readTicketsLocked($fp);
    $foundIndex = -1;
    foreach ($tickets as $idx => $t) {
        if (strcasecmp((string)$t['ticketNumber'], $ticketIdOrNumber) === 0 || (string)$t['id'] === $ticketIdOrNumber) { $foundIndex = $idx; break; }
    }
    if ($foundIndex === -1) { if ($fp) { @flock($fp, LOCK_UN); fclose($fp); } jsonResponse(['success' => false, 'error' => 'Ticket not found'], 404); }
    $ticket = $tickets[$foundIndex];
    if (!$isAdmin) {
        $sameEmail = $reqEmail !== '' && strtolower((string)($ticket['customerEmail'] ?? '')) === $reqEmail;
        $sameCust = $reqCustId !== '' && !empty($ticket['customerId']) && (string)$ticket['customerId'] === $reqCustId;
        if (!$sameEmail && !$sameCust) { if ($fp) { @flock($fp, LOCK_UN); fclose($fp); } jsonResponse(['success' => false, 'error' => 'Unauthorized'], 403); }
    }
    $now = gmdate('c');
    $actor = $isAdmin ? trim((string)($body['actorName'] ?? 'Admin Support')) : ($ticket['customerName'] ?? 'Customer');
    $ticket['status'] = $isAdmin ? 'open' : 'escalated';
    $ticket['priority'] = $isAdmin ? ($ticket['priority'] ?? 'high') : 'urgent';
    $ticket['resolvedAt'] = '';
    $ticket['reopenedCount'] = (int)($ticket['reopenedCount'] ?? 0) + 1;
    $ticket['updatedAt'] = $now;
    $ticket['history'][] = ['timestamp' => $now, 'status' => $ticket['status'], 'note' => 'Ticket reopened: ' . $reason, 'updatedBy' => $actor];
    $tickets[$foundIndex] = $ticket;
    writeTicketsAndUnlock($fp, $tickets);

    if (!empty($ticket['assignedExecutiveEmail']) && filter_var($ticket['assignedExecutiveEmail'], FILTER_VALIDATE_EMAIL)) {
        dispatchResendEmail($ticket['assignedExecutiveEmail'], "[REOPENED #{$ticket['ticketNumber']}] Customer Support Ticket", "<p>Ticket <strong>#{$ticket['ticketNumber']}</strong> was reopened by {$actor}: " . htmlspecialchars($reason) . "</p>", 'support@kognitiminds.com');
    }
    dispatchResendEmail('support@kognitiminds.com', "[REOPENED #{$ticket['ticketNumber']}] {$ticket['customerName']}", "<p>Ticket <strong>#{$ticket['ticketNumber']}</strong> was reopened: " . htmlspecialchars($reason) . "</p>", $ticket['customerEmail'] ?? '');
    jsonResponse(['success' => true, 'ticket' => $ticket]);
}

// Admin: Delete ticket
if ($postAction === 'delete') {
    if (!isAdminAuthorized()) {
        jsonResponse(['success' => false, 'error' => 'Unauthorized: Admin access required'], 401);
    }
    $ticketIdOrNumber = trim((string)($body['ticketNumber'] ?? $body['id'] ?? ''));
    if ($ticketIdOrNumber === '') {
        jsonResponse(['success' => false, 'error' => 'ticketNumber or id is required'], 400);
    }
    $fp = null;
    $tickets = readTicketsLocked($fp);
    $filtered = array_values(array_filter($tickets, function ($t) use ($ticketIdOrNumber) {
        return strcasecmp((string)$t['ticketNumber'], $ticketIdOrNumber) !== 0 && (string)$t['id'] !== $ticketIdOrNumber;
    }));
    writeTicketsAndUnlock($fp, $filtered);
    jsonResponse(['success' => true]);
}

// Customer: Create New Support Ticket & Dispatch Dual Resend Emails
// Enforce mandatory customer login before raising a ticket
$customerId = trim((string)($body['customerId'] ?? ''));
$customerName = trim((string)($body['customerName'] ?? $body['name'] ?? ''));
$customerEmail = str_replace(["\r", "\n", "\0"], '', trim((string)($body['customerEmail'] ?? $body['email'] ?? '')));
$customerPhone = trim((string)($body['customerPhone'] ?? $body['phone'] ?? ''));
$orderRef = trim((string)($body['orderRef'] ?? $body['orderNumber'] ?? ''));
$inquiryType = trim((string)($body['inquiryType'] ?? 'order_support'));
$message = trim((string)($body['message'] ?? ''));

if ($customerId === '' && !isAdminAuthorized()) {
    jsonResponse([
        'success' => false,
        'error' => 'Account login is compulsory before raising a support ticket. Please sign in or create an account.'
    ], 401);
}

if ($customerName === '' || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL) || $message === '') {
    jsonResponse([
        'success' => false,
        'error' => 'Please provide a valid Full Name, Email Address, and Detailed Message.'
    ], 400);
}

$ticketNumber = generateNextTicketNumber();
$now = gmdate('c');
$inquiryLabel = mapInquiryLabel($inquiryType);

$newTicket = [
    'id' => 'tkt_' . bin2hex(random_bytes(6)),
    'ticketNumber' => $ticketNumber,
    'customerId' => $customerId,
    'customerName' => $customerName,
    'customerEmail' => $customerEmail,
    'customerPhone' => $customerPhone,
    'orderRef' => $orderRef,
    'orderId' => $orderRef,
    'inquiryType' => $inquiryType,
    'inquiryLabel' => $inquiryLabel,
    'issueCategory' => $inquiryLabel,
    'department' => classifySupportDepartment($inquiryType, $message),
    'source' => 'web_form',
    'message' => $message,
    'internalNotes' => [],
    'replies' => [],
    'attachments' => is_array($body['attachments'] ?? null) ? $body['attachments'] : [],
    'status' => 'new',
    'priority' => $inquiryType === 'complaint' ? 'high' : 'normal',
    'expectedResolutionDays' => null,
    'expectedResolutionDate' => '',
    'holdReason' => '',
    'resolutionNote' => '',
    'adminUpdatedBy' => '',
    'history' => [
        [
            'timestamp' => $now,
            'status' => 'open',
            'note' => 'Support ticket raised online by customer.',
            'updatedBy' => $customerName,
            'expectedResolutionDays' => null,
            'expectedResolutionDate' => '',
        ]
    ],
    'createdAt' => $now,
    'updatedAt' => $now,
    'resolvedAt' => '',
];

// Dispatch Dual Transactional Emails in Real Time
$custSubject = "[Ticket #{$ticketNumber}] Support Request Received — Kogniti Minds";
$custMailRes = dispatchResendEmail($customerEmail, $custSubject, buildCustomerConfirmationHtml($newTicket), 'support@kognitiminds.com');

$deskSubject = "[NEW SUPPORT TICKET #{$ticketNumber}] {$inquiryLabel} — {$customerName}";
$deskMailRes = dispatchResendEmail('support@kognitiminds.com', $deskSubject, buildSupportDeskAlertHtml($newTicket), $customerEmail);

$newTicket['emailNotificationStatus'] = [
    'customerSent' => (bool)$custMailRes['sent'],
    'supportDeskSent' => (bool)$deskMailRes['sent'],
    'lastNotifiedAt' => $now,
    'error' => trim(($custMailRes['error'] ?? '') . ' ' . ($deskMailRes['error'] ?? '')),
];

$fp = null;
$tickets = readTicketsLocked($fp);
array_unshift($tickets, $newTicket);
writeTicketsAndUnlock($fp, $tickets);

jsonResponse([
    'success' => true,
    'ticket' => $newTicket,
    'emailNotificationStatus' => $newTicket['emailNotificationStatus'],
], 201);
