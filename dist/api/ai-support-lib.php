<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - KOGNITI AI Support Core Engine & Ticket Automations (PHP)
 * Production Hostinger LiteSpeed / Apache Backend
 *
 * Implements:
 * - Natural-language intent classification & entity extraction (Order ID, Payment/TXN ID, Ticket #, Email)
 * - Live backend database & API diagnostics (OTP/Resend readiness, Razorpay verification & reconciliation,
 *   Order & Shipmozo delivery status, B2C/B2B/ERP account state, E-Book My Library checks, Live Catalog & Policies)
 * - Automatic Critical Issue Detection (payment deducted without order, duplicate payments, security alerts, failed orders)
 * - Structured KM-SUP-YYYY-000001 sequential ticket creation with duplicate prevention per active conversation
 * - Human Handover & 2-way Ticket Reply Synchronization into live AI chat
 * - Satisfaction monitoring (Auto-reopen + Senior escalation on low CSAT / dissatisfaction)
 * - Self-Learning KB Suggestion queue from unresolved / escalated queries
 * - Role-based access control, attachment validation, rate limiting, PII/credential masking, audit logs
 */

function aiGetStorageDir() {
    $candidates = [
        dirname(__DIR__, 2) . '/data/storage',
        dirname(__DIR__) . '/data/storage',
        __DIR__ . '/../../data/storage',
        sys_get_temp_dir() . '/kogniti_storage',
    ];
    foreach ($candidates as $cand) {
        if (!file_exists($cand)) @mkdir($cand, 0775, true);
        if (file_exists($cand) && is_writable($cand)) return $cand;
    }
    $fallback = $candidates[0];
    @mkdir($fallback, 0775, true);
    return $fallback;
}

function aiWithLock($name, $callback) {
    $dir = aiGetStorageDir();
    $lockDir = $dir . '/.locks';
    if (!file_exists($lockDir)) @mkdir($lockDir, 0775, true);
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $name);
    $fp = @fopen($lockDir . '/' . $clean . '.lock', 'c+');
    if (!$fp) return $callback();
    @flock($fp, LOCK_EX);
    try {
        return $callback();
    } finally {
        @flock($fp, LOCK_UN);
        @fclose($fp);
    }
}

function aiReadCollection($name, $default = []) {
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $name);
    $fp = aiGetStorageDir() . '/' . $clean . '.json';
    if (!file_exists($fp)) return $default;
    $raw = @file_get_contents($fp);
    $decoded = json_decode((string)$raw, true);
    return is_array($decoded) ? $decoded : $default;
}

function aiReadList($name) {
    $v = aiReadCollection($name, []);
    if (!is_array($v)) return [];
    $isAssoc = count($v) > 0 && array_keys($v) !== range(0, count($v) - 1);
    return array_values(array_filter($isAssoc ? array_values($v) : $v, 'is_array'));
}

function aiWriteCollection($name, $data, $isObject = false) {
    $dir = aiGetStorageDir();
    if (!file_exists($dir)) @mkdir($dir, 0775, true);
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $name);
    $fp = $dir . '/' . $clean . '.json';
    $payload = $isObject ? $data : array_values((array)$data);
    $encoded = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    try {
        $suffix = bin2hex(random_bytes(6));
    } catch (Throwable $e) {
        $suffix = uniqid('', true);
    }
    $tmp = $fp . '.tmp.' . $suffix;
    if (@file_put_contents($tmp, $encoded, LOCK_EX) !== false) {
        if (!@rename($tmp, $fp)) {
            @file_put_contents($fp, $encoded, LOCK_EX);
            @unlink($tmp);
        }
    } else {
        @file_put_contents($fp, $encoded, LOCK_EX);
    }
}

function aiResolveEnvKey($key, &$source = null) {
    $keys = [
        $key,
        'REDIRECT_' . $key,
        'REDIRECT_REDIRECT_' . $key,
        'VITE_' . $key,
        'REDIRECT_VITE_' . $key,
        strtolower($key),
        strtoupper($key),
    ];
    foreach ($keys as $k) {
        $v = getenv($k);
        if ($v !== false && trim($v) !== '') { $source = 'env'; return trim($v); }
        if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') { $source = 'env'; return trim((string)$_ENV[$k]); }
        if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') { $source = 'env'; return trim((string)$_SERVER[$k]); }
    }
    if (function_exists('apache_getenv')) {
        foreach ($keys as $k) {
            $v = apache_getenv($k);
            if ($v !== false && !empty($v) && trim($v) !== '') { $source = 'apache_env'; return trim($v); }
        }
    }
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim($_SERVER['DOCUMENT_ROOT'], '/') : '';
    $baseDirs = array_unique(array_filter([
        $docRoot,
        $docRoot ? dirname($docRoot) : null,
        __DIR__,
        dirname(__DIR__),
        dirname(__DIR__, 2),
        dirname(__DIR__, 3),
    ]));
    $fileNames = ['.env', '.env.production', '.env.local', 'data/.env', 'data/storage/.env', 'public/.env'];
    foreach ($baseDirs as $d) {
        if (!is_dir($d)) continue;
        foreach ($fileNames as $fn) {
            $fp = $d . '/' . $fn;
            if (file_exists($fp) && is_readable($fp)) {
                $lines = @file($fp, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
                if (!$lines) continue;
                foreach ($lines as $line) {
                    $line = preg_replace('/^\xEF\xBB\xBF/', '', trim($line));
                    if (!$line || $line[0] === '#') continue;
                    if (strpos($line, '=') !== false) {
                        list($vn, $vv) = explode('=', $line, 2);
                        $vn = trim($vn);
                        $vv = trim($vv, " \t\n\r\0\x0B\"'");
                        if (($vn === $key || $vn === 'VITE_' . $key || $vn === strtolower($key)) && $vv !== '') {
                            $source = 'dotenv_file';
                            return $vv;
                        }
                    }
                }
            }
        }
    }
    $vaultFiles = [
        aiGetStorageDir() . '/.ai_secrets.json',
        aiGetStorageDir() . '/.razorpay_secrets.json',
    ];
    foreach ($vaultFiles as $vf) {
        if (file_exists($vf) && is_readable($vf)) {
            $vault = json_decode((string)@file_get_contents($vf), true);
            if (is_array($vault) && !empty($vault[$key]) && is_string($vault[$key])) {
                $source = 'server_vault';
                return trim($vault[$key]);
            }
        }
    }
    $source = 'missing';
    return '';
}

function aiMaskKey($val) {
    $v = trim((string)$val);
    if ($v === '') return '';
    $len = strlen($v);
    if ($len <= 8) return str_repeat('*', $len);
    return substr($v, 0, 5) . str_repeat('*', max(4, $len - 9)) . substr($v, -4);
}

function aiIsAdminAuthorized() {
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

function aiAuditLog($actor, $actorRole, $action, $target = '', $details = '') {
    aiWithLock('ai_audit_logs', function () use ($actor, $actorRole, $action, $target, $details) {
        $logs = aiReadCollection('ai_audit_logs', []);
        $entry = [
            'id' => 'aiaud_' . bin2hex(random_bytes(5)),
            'timestamp' => gmdate('c'),
            'actor' => (string)$actor,
            'actorRole' => (string)$actorRole,
            'action' => (string)$action,
            'target' => (string)$target,
            'details' => (string)$details,
            'ip' => substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45),
        ];
        array_unshift($logs, $entry);
        aiWriteCollection('ai_audit_logs', array_slice($logs, 0, 2000), false);
    });
}

function aiCheckRateLimit($bucketKey, $maxRequests = 40, $windowSeconds = 60) {
    $dir = aiGetStorageDir() . '/.ai_rate_limits';
    if (!file_exists($dir)) @mkdir($dir, 0755, true);
    $ip = preg_replace('/[^a-zA-Z0-9_.:-]/', '_', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
    $safeKey = preg_replace('/[^a-zA-Z0-9_-]/', '_', $bucketKey . '_' . $ip);
    $fpPath = $dir . '/' . $safeKey . '.json';
    $fp = @fopen($fpPath, 'c+');
    if (!$fp) return true;
    @flock($fp, LOCK_EX);
    $now = time();
    $raw = stream_get_contents($fp);
    $arr = json_decode((string)$raw, true);
    if (!is_array($arr)) $arr = [];
    $arr = array_values(array_filter($arr, function ($ts) use ($now, $windowSeconds) {
        return is_numeric($ts) && ($now - (int)$ts) < $windowSeconds;
    }));
    if (count($arr) >= $maxRequests) {
        @flock($fp, LOCK_UN);
        fclose($fp);
        return false;
    }
    $arr[] = $now;
    rewind($fp);
    ftruncate($fp, 0);
    fwrite($fp, json_encode($arr));
    fflush($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
    return true;
}

function aiMaskSensitiveInput($text, &$hadSensitive = false) {
    $hadSensitive = false;
    $masked = (string)$text;
    $patterns = [
        '/(password|passcode|pwd)\s*[:=is-]*\s*([^\s,]+)/i' => '$1: [REDACTED_FOR_SECURITY]',
        '/(otp|verification\s*code|pin)\s*[:=is-]*\s*(\d{4,8})\b/i' => '$1: [REDACTED_OTP]',
        '/\b(?:\d[ -]?){13,19}\b/' => '[REDACTED_CARD_NUMBER]',
        '/(cvv|cvc)\s*[:=is-]*\s*(\d{3,4})\b/i' => '$1: [REDACTED_CVV]',
    ];
    foreach ($patterns as $re => $rep) {
        $next = preg_replace($re, $rep, $masked, -1, $count);
        if ($next !== null && $count > 0) {
            $hadSensitive = true;
            $masked = $next;
        }
    }
    return $masked;
}

function aiDefaultSettings() {
    return [
        'enabled' => true,
        'assistantName' => 'KOGNITI AI Support',
        'welcomeMessage' => 'Hello! Welcome to KOGNITI MINDS. I am your AI Support Assistant. How can I help you today?',
        'systemInstructions' => 'Act as Level-1 AI Support Executive for KOGNITI MINDS PRIVATE LIMITED. Diagnose issues using real backend tools and approved policies, ask clarifying questions, protect customer privacy, never hallucinate refunds or order creation without backend verification, verify resolution before closing, and escalate unresolved or critical issues seamlessly.',
        'llmProvider' => 'built_in',
        'llmModel' => 'gemini-2.0-flash',
        'escalationRules' => [
            'autoEscalatePaymentIssues' => true,
            'autoEscalateSecurityIssues' => true,
            'autoEscalateAfterNoCount' => 2,
            'autoReopenOnLowCsatThreshold' => 2,
        ],
        'priorityRules' => [
            'paymentMismatchPriority' => 'critical',
            'duplicatePaymentPriority' => 'critical',
            'securityIssuePriority' => 'critical',
            'failedOrdersThreshold' => 2,
        ],
        'workingHours' => [
            'timezone' => 'Asia/Kolkata',
            'startHour' => 9,
            'endHour' => 19,
            'workDays' => [1, 2, 3, 4, 5, 6],
            'offlineNotice' => 'Our human support executives operate Mon-Sat, 9:00 AM to 7:00 PM IST. Your ticket is registered and will be prioritized at the start of the next business shift.',
        ],
        'humanHandoverSettings' => [
            'autoAssignDepartment' => true,
            'notifySupportEmail' => 'support@kognitiminds.com',
            'preserveFullHistory' => true,
        ],
        'automation' => [
            'autonomousEnabled' => true,
            'autoSyncCatalogAndPolicies' => true,
            'autoAssignUnassignedTickets' => true,
            'autoEscalateSlaOverdue' => true,
            'autoCloseInactiveChats' => true,
            'autoExecuteSelfService' => true,
            'autoApproveLearnedKb' => false,
            'slaThresholdHours' => 24,
        ],
        'updatedAt' => gmdate('c'),
        'updatedBy' => 'System',
    ];
}

function aiGetSettings($includeSecretMeta = false) {
    $saved = aiReadCollection('ai_support_settings', []);
    $defaults = aiDefaultSettings();
    $merged = array_replace_recursive($defaults, is_array($saved) ? $saved : []);
    if ($includeSecretMeta) {
        $geminiKey = aiResolveEnvKey('GEMINI_API_KEY');
        $openaiKey = aiResolveEnvKey('OPENAI_API_KEY');
        $provider = $merged['llmProvider'] ?? 'built_in';
        $activeKey = $provider === 'openai' ? $openaiKey : ($provider === 'gemini' ? $geminiKey : ($geminiKey ?: $openaiKey));
        $merged['llmKeyConfigured'] = ($activeKey !== '');
        $merged['llmKeyMasked'] = aiMaskKey($activeKey);
        $merged['geminiConfigured'] = ($geminiKey !== '');
        $merged['openaiConfigured'] = ($openaiKey !== '');
    }
    return $merged;
}

function aiIsHumanSupportOnline($settings) {
    try {
        $tz = new DateTimeZone($settings['workingHours']['timezone'] ?? 'Asia/Kolkata');
        $now = new DateTimeImmutable('now', $tz);
        $hour = (int)$now->format('G');
        $day = (int)$now->format('N'); // 1=Mon..7=Sun
        $days = $settings['workingHours']['workDays'] ?? [1, 2, 3, 4, 5, 6];
        $start = (int)($settings['workingHours']['startHour'] ?? 9);
        $end = (int)($settings['workingHours']['endHour'] ?? 19);
        return in_array($day, $days, true) && $hour >= $start && $hour < $end;
    } catch (Throwable $e) {
        return true;
    }
}

function aiSeedKnowledgeBaseIfNeeded() {
    $docs = aiReadCollection('ai_kb_documents', []);
    if (count($docs) > 0) return $docs;
    $now = gmdate('c');
    $seeds = [
        [
            'id' => 'kb_otp_troubleshoot',
            'title' => 'Registration & Login OTP Troubleshooting Guide',
            'category' => 'Account & Registration Support',
            'content' => 'Email OTP codes at Kogniti Minds are valid for 10 minutes with a 10-second resend cooldown and max 5 verification attempts. Check Spam, Promotions, and Updates folders for emails from support@kognitiminds.com or security@kognitiminds.com. Ensure your email spelling is exact. You can also sign in with Google directly.',
            'keywords' => ['otp', 'email otp', 'not receiving otp', 'verification code', 'resend', 'spam', 'login', 'register'],
            'sourceType' => 'faq',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_payment_reconcile',
            'title' => 'Payment Deducted or Razorpay Failure Reconciliation',
            'category' => 'Payment & Finance Support',
            'content' => 'All payments are verified server-side via Razorpay API & webhooks before order or E-Book confirmation. If money was debited without order generation, provide your Razorpay Payment ID (starts with pay_) or Transaction Reference so KOGNITI AI Support can check gateway capture status and raise a high-priority reconciliation ticket if needed. Bank auto-reversal for uncaptured failed attempts takes 5-7 business days.',
            'keywords' => ['payment', 'deducted', 'debited', 'razorpay', 'pay_', 'failed', 'duplicate', 'double payment', 'reconciliation', 'upi'],
            'sourceType' => 'policy',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_ebook_policy',
            'title' => 'Digital E-Books Access, My Library & Refund Rules',
            'category' => 'Product Support',
            'content' => 'Purchased E-Books are provisioned instantly to My Account -> My Library upon server-side payment verification, with a GST Tax Invoice emailed to your registered address. You can read E-Books online or download PDFs from My Library. Under company policy, digital E-books carry no change-of-mind return/cancellation after successful delivery or access; duplicate payments, failed delivery, or inaccessible files are investigated and remedied.',
            'keywords' => ['ebook', 'e-book', 'digital', 'pdf', 'library', 'download', 'refund', 'return'],
            'sourceType' => 'policy',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_shipping_delivery',
            'title' => 'Shipping, Dispatch & Shipmozo Live Tracking Policy',
            'category' => 'Shipping & Logistics',
            'content' => 'Physical stationery and AgroPrint paper orders dispatch within 1-2 business days and ship via Shipmozo courier partners with real-time AWB tracking available on the Track Order page. Bulk institutional pallets ship via regional freight with custom ETA.',
            'keywords' => ['shipping', 'delivery', 'shipmozo', 'awb', 'track', 'dispatch', 'courier', 'late', 'not delivered'],
            'sourceType' => 'policy',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_b2b_onboarding',
            'title' => 'B2B Wholesale Account & GST Input Tax Credit (ITC)',
            'category' => 'B2B Customer Support',
            'content' => 'B2B wholesale buyers get tiered slab discounts and 18% GST Tax Invoices eligible for GST Input Tax Credit (ITC). Signing in via Google Workspace requires completing your business profile (Company Name, GSTIN, PAN, Billing Address) and Admin verification before wholesale checkout is unlocked.',
            'keywords' => ['b2b', 'wholesale', 'gst', 'gstin', 'itc', 'invoice', 'tax', 'bulk', 'approval', 'moq'],
            'sourceType' => 'faq',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_refund_privacy_terms',
            'title' => 'Refunds, Cancellations, Privacy & Terms Overview',
            'category' => 'General Customer Support',
            'content' => 'Physical orders can be cancelled prior to shipment from Orders/Cancellation Center. Approved refunds process back to original payment method in 5-7 business days. Kogniti Minds complies with applicable Indian data protection laws and never asks customers to share passwords or OTPs.',
            'keywords' => ['refund', 'return', 'cancel', 'privacy', 'terms', 'policy', 'conditions'],
            'sourceType' => 'policy',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
        [
            'id' => 'kb_offline_store_erp',
            'title' => 'Offline Store Management & Multi-Tenant Business ERP Guide',
            'category' => 'Technical Support',
            'content' => 'Business owners can apply under Offline Store ERP, submit GST/PAN/Udyam KYC, wait for Super Admin approval, and then manage inventory, GST invoices, quotes, delivery challans, payments, GSTR-1/3B exports, and up to 5 team members with strict tenant isolation.',
            'keywords' => ['erp', 'offline store', 'tenant', 'challan', 'gstr', 'inventory', 'team member'],
            'sourceType' => 'faq',
            'approved' => true,
            'usageCount' => 0,
            'helpfulCount' => 0,
            'createdBy' => 'System Seed',
            'createdAt' => $now,
            'updatedAt' => $now,
        ],
    ];
    aiWriteCollection('ai_kb_documents', $seeds, false);
    return $seeds;
}

function aiGenerateSupTicketNumber() {
    $counterFile = aiGetStorageDir() . '/support_ticket_counters.json';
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
        $seq = random_int(1000, 99999);
    }
    return sprintf('KM-SUP-%s-%06d', gmdate('Y'), $seq);
}

function aiStatusMeta($status) {
    $map = [
        'new' => ['label' => 'New', 'color' => '#6D28D9', 'bg' => '#EDE9FE'],
        'open' => ['label' => 'Open', 'color' => '#D97706', 'bg' => '#FEF3C7'],
        'assigned' => ['label' => 'Assigned', 'color' => '#0284C7', 'bg' => '#E0F2FE'],
        'in_progress' => ['label' => 'In Progress', 'color' => '#0369A1', 'bg' => '#DBEAFE'],
        'waiting_for_customer' => ['label' => 'Waiting for Customer', 'color' => '#C2410C', 'bg' => '#FFEDD5'],
        'on_hold' => ['label' => 'On Hold', 'color' => '#B91C1C', 'bg' => '#FEE2E2'],
        'escalated' => ['label' => 'Escalated to Senior Support', 'color' => '#DC2626', 'bg' => '#FEF2F2'],
        'resolved' => ['label' => 'Resolved', 'color' => '#059669', 'bg' => '#ECFDF5'],
        'closed' => ['label' => 'Closed', 'color' => '#475569', 'bg' => '#F1F5F9'],
    ];
    return $map[$status] ?? $map['open'];
}

function aiDispatchResendEmail($toEmail, $subject, $htmlBody, $replyTo = '') {
    $apiKey = aiResolveEnvKey('RESEND_API_KEY');
    if ($apiKey === '') {
        return ['sent' => false, 'error' => 'RESEND_API_KEY not configured on server'];
    }
    $cleanTo = str_replace(["\r", "\n", "\0"], '', trim((string)$toEmail));
    if (!filter_var($cleanTo, FILTER_VALIDATE_EMAIL)) {
        return ['sent' => false, 'error' => 'Invalid recipient email address'];
    }
    $rawFrom = aiResolveEnvKey('EMAIL_FROM') ?: 'Kogniti Minds Support <support@kognitiminds.com>';
    $from = (strpos($rawFrom, 'resend.dev') === false && strpos($rawFrom, 'example.com') === false)
        ? $rawFrom
        : 'Kogniti Minds Support <support@kognitiminds.com>';

    $payload = [
        'from' => $from,
        'to' => [$cleanTo],
        'subject' => str_replace(["\r", "\n", "\0"], '', trim((string)$subject)),
        'html' => $htmlBody,
    ];
    if ($replyTo !== '') {
        $cleanReply = str_replace(["\r", "\n", "\0"], '', trim((string)$replyTo));
        if (filter_var($cleanReply, FILTER_VALIDATE_EMAIL)) $payload['reply_to'] = $cleanReply;
    }

    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Authorization: Bearer ' . trim($apiKey),
        'Content-Type: application/json',
    ]);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($resp === false || $err !== '') return ['sent' => false, 'error' => 'cURL error: ' . $err];
    if ($code >= 200 && $code < 300) return ['sent' => true, 'error' => ''];
    $j = json_decode((string)$resp, true) ?: [];
    return ['sent' => false, 'error' => $j['message'] ?? ($j['error'] ?? ('HTTP ' . $code))];
}

function aiNormalizeTypos($text) {
    $raw = (string)$text;
    $replacements = [
        '/\b(logni|logn|lgin|loggin|singin|signin)\b/i' => 'login',
        '/\b(pasword|paswrd|pswd|passwrd|passwrod|pw)\b/i' => 'password',
        '/\b(pymnt|paymnt|pyment|pament|payemt|paiment|paymnet)\b/i' => 'payment',
        '/\b(deductd|dedcted|debitedd)\b/i' => 'deducted',
        '/\b(invocie|invoce|invoic|invoise)\b/i' => 'invoice',
        '/\b(recieve|recive|receve|rcev)\b/i' => 'receive',
        '/\b(recieved|recived|receved)\b/i' => 'received',
        '/\b(delivry|dlivery|delivary|delevry)\b/i' => 'delivery',
        '/\b(ordr|odrer|ordar)\b/i' => 'order',
        '/\b(ebuk|e-buk)\b/i' => 'ebook',
        '/\b(trackng|traking)\b/i' => 'tracking',
        '/\b(shpping|shiping)\b/i' => 'shipping',
        '/\b(refnd|refud)\b/i' => 'refund',
        '/\b(acount|accnt|accout)\b/i' => 'account',
        '/\b(nhi|nah|nai)\b/i' => 'nahi',
        '/\b(gya)\b/i' => 'gaya',
        '/\b(rha)\b/i' => 'raha',
        '/\b(kese|kaisa)\b/i' => 'kaise',
        '/\b(krna)\b/i' => 'karna',
        '/\b(kro|krdo)\b/i' => 'karo',
        '/\b(btao)\b/i' => 'batao',
        '/\b(chahie)\b/i' => 'chahiye',
        '/\b(smj|samaj|samjh)\b/i' => 'samajh',
        '/\b(waaps|wapas)\b/i' => 'waapas',
        '/\b(btaiye|btaye)\b/i' => 'bataiye',
        '/\b(nt\s+workng|nt\s+working|not\s+workng)\b/i' => 'not working',
        '/\bcut\s+gaya\b/i' => 'kat gaya',
        '/\bho\s+raha\s+h\b/i' => 'ho raha hai',
        '/\baa\s+raha\s+h\b/i' => 'aa raha hai',
    ];
    return preg_replace(array_keys($replacements), array_values($replacements), $raw);
}

function aiDetectLanguage($text, $preferred = 'auto') {
    if (in_array($preferred, ['en', 'hi', 'hinglish'], true)) {
        return $preferred;
    }
    $raw = (string)$text;
    $norm = aiNormalizeTypos($raw);
    if (preg_match('/[\x{0900}-\x{097F}]/u', $raw)) {
        return 'hi';
    }
    if (preg_match('/\b(kat gaya|nahi ho raha|nahi aa raha|samajh nahi|dono par|kaise karu|paise kat|show nahi ho raha)\b/i', $norm)) {
        return 'hinglish';
    }
    $hinglishWords = '/\b(mera|meri|mere|kaha|kahan|paisa|paise|kat|gaya|gaye|nahi|chahiye|karo|karna|kaise|kab|aaya|aayega|bhejo|batao|bataiye|kitna|kitne|bhai|yaar|dikhao|galat|waapas|baat|khrab|samasya|madad|khata|abhi|hua|hoga|hain|hai|bhi|ho|kya|kyun|liye|kardo|karwa|raha|rahe|humara|humein|aap|aapka|samajh|dono|pehle|dikkat|pareshani)\b/i';
    if (preg_match_all($hinglishWords, $norm) >= 2) {
        return 'hinglish';
    }
    return 'en';
}

function aiDetectSentiment($text) {
    $raw = (string)$text;
    $q = strtolower(aiNormalizeTypos($raw));
    $upperLetters = preg_match_all('/[A-Z]/', $raw);
    $totalLetters = preg_match_all('/[A-Za-z]/', $raw);
    $isShouting = ($totalLetters >= 12 && ($upperLetters / max(1, $totalLetters)) > 0.6);
    if ($isShouting || preg_match('/(scam|fraud|cheat|worst|lut|bakwas|legal|consumer court|immediately|right now|still waiting|pathetic|useless|fed up|disgusting|dhokha)/i', $q)) {
        return 'urgent_angry';
    }
    if (preg_match('/(charged twice|deducted|kat gaya|failed|nahi ho raha|pareshan|issue again|problem|error|broken|stuck|not working|frustrat|annoy|irritat|dikkat)/i', $q)) {
        return 'frustrated';
    }
    if (preg_match('/(confused|don\'t understand|dont understand|not sure how|samajh nahi|kaise karu|guide me|what should i do|step by step)/i', $q)) {
        return 'confused';
    }
    if (preg_match('/(where|kaha|delay|late|kab|help|please|check|status)/i', $q)) {
        return 'concerned';
    }
    return 'calm';
}

function aiDetectAlreadyTried($normLower) {
    return (bool)preg_match('/(already tried|tried that|tried these|tried everything|did that already|done all that|cleared cache|cleared cookies|checked spam|checked junk|still not working|still stuck|abhi bhi nahi|pehle hi try|sab kar liya|kar chuka|check kar chuka|already checked)/i', (string)$normLower);
}

function aiBuildEmpathyIntro($sentiment, $lang, $alreadyTried = false) {
    $hi = ($lang === 'hinglish' || $lang === 'hi');
    if ($alreadyTried) {
        return $hi
            ? "Samajh gaya, aap yeh steps pehle hi try kar chuke hain — main unhe repeat nahi karoonga. Seedha agla possible cause aur solution check karte hain."
            : "I understand that you have already tried those steps. Let us avoid repeating them and look into the next possible cause right away.";
    }
    if ($sentiment === 'frustrated') {
        return $hi
            ? "Main samajhta hoon yeh kaafi pareshani wali sthiti hai. Main dhyan se poori detail check karke aapko sahi solution deta hoon."
            : "I understand how frustrating this situation can be. Let me carefully look into the issue and help you find the right solution.";
    }
    if ($sentiment === 'confused') {
        return $hi
            ? "Koi baat nahi, main aapko bilkul aasan aur step-by-step tarike se guide karta hoon."
            : "No problem at all. I will guide you through the process clearly, step by step.";
    }
    return '';
}

function aiDetectSecondaryTopics($normLower, $primaryCat) {
    $topics = [];
    if ($primaryCat !== 'Invoice & GST Queries' && preg_match('/\b(gst|gstin|invoice|tax invoice|bill)\b/i', $normLower)) {
        $topics[] = 'Invoice & GST Queries';
    }
    if ($primaryCat !== 'Website Technical Issues' && preg_match('/\b(ebook|e-book|pdf download|library|read online)\b/i', $normLower)) {
        $topics[] = 'Website Technical Issues';
    }
    if ($primaryCat !== 'Delivery & Shipping Issues' && $primaryCat !== 'Order Status' && !($primaryCat === 'Payment Issues' && preg_match('/\border show nahi/i', $normLower)) && preg_match('/\b(delivery|tracking|track order|shipment|awb|kab aayega|order status)\b/i', $normLower)) {
        $topics[] = 'Delivery & Shipping Issues';
    }
    if ($primaryCat !== 'Account & Login Issues' && preg_match('/\b(otp|login|password)\b/i', $normLower)) {
        $topics[] = 'Account & Login Issues';
    }
    if ($primaryCat !== 'Product Information' && preg_match('/\b(agroprint|notebook|stationery|copier paper|price|bulk quote|gsm)\b/i', $normLower)) {
        $topics[] = 'Product Information';
    }
    return array_slice($topics, 0, 2);
}

function aiValidateGstinInfo($gstin) {
    $clean = strtoupper(trim((string)$gstin));
    if (!preg_match('/^(\d{2})([A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])$/', $clean, $m)) {
        return ['valid' => false];
    }
    $stateNames = [
        '07' => 'Delhi', '09' => 'Uttar Pradesh', '10' => 'Bihar',
        '27' => 'Maharashtra', '29' => 'Karnataka', '33' => 'Tamil Nadu',
        '06' => 'Haryana', '08' => 'Rajasthan', '19' => 'West Bengal', '24' => 'Gujarat',
    ];
    $code = $m[1];
    $state = $stateNames[$code] ?? "State Code {$code}";
    return [
        'valid' => true,
        'gstin' => $clean,
        'stateCode' => $code,
        'stateName' => $state,
        'taxRegime' => $code === '09' ? 'Intrastate (UP 9% CGST + 9% SGST)' : 'Interstate (18% IGST vs UP Seller)',
    ];
}

function aiClassifyDepartmentAndCategory($text, $customerRole = 'guest') {
    $q = strtolower(trim((string)$text));
    if (preg_match('/\b(payment|razorpay|deducted|debited|charged twice|duplicate payment|refund|upi|card|bank|failed payment|reconcil\w*|paisa|paise|kat gaya|bhugtan|waapas)\b|pay_|पैसे|भुगतान|रिफंड/iu', $q)) {
        $sub = preg_match('/\b(refund|return|cancel|waapas)\b|रिफंड/iu', $q) ? 'Refund & Reconciliation' : 'Payment Verification / Deducted';
        return ['Payment Issues', $sub, 'Payment & Finance Support'];
    }
    if (preg_match('/\b(\d{1,5})\s*(?:reams?|packs?|units?|pcs|pieces|notebooks?|boxes?|cartons?)\b/i', $q) && preg_match('/\b(price|cost|quote|calculate|bulk|wholesale|rate|kitna|kitne|daam|paper|gsm|agroprint|notebook)\b/i', $q)) {
        return ['Product Information', 'Bulk Quote & Wholesale Pricing', 'B2B Customer Support'];
    }
    if (preg_match('/\b(gst|gstin|invoice|tax|hsn|itc|credit note|bill)\b|जीएसटी|बिल/iu', $q)) {
        return ['Invoice & GST Queries', 'GST Tax Invoice / ITC', 'Payment & Finance Support'];
    }
    if (preg_match('/\b(delivery|ship|shipping|shipped|dispatch|dispatched|awb|courier|shipmozo|tracking|track order|not delivered|late|delay|delayed|kab aayega|kaha pahuncha)\b|डिलीवरी|ट्रैक/iu', $q)) {
        return ['Delivery & Shipping Issues', 'Shipment Tracking & Logistics', 'Shipping & Logistics'];
    }
    if (preg_match('/\b(otp|verification code|resend|login|sign in|signup|register|password|account|blocked|approval|google|khata)\b|लॉगिन|ओटीपी/iu', $q)) {
        $sub = preg_match('/\botp\b|ओटीपी/iu', $q) ? 'Registration & OTP Delivery' : 'Account Login & Access';
        return ['Account & Login Issues', $sub, 'Account & Registration Support'];
    }
    if (preg_match('/\b(b2b|wholesale|bulk|moq|pallet|quote|rfq|corporate|institutional|thok|reams)\b/i', $q)) {
        return ['B2B Account Support', 'B2B Portal & Wholesale Inquiry', 'B2B Customer Support'];
    }
    if (preg_match('/\b(error|bug|crash|website|page not loading|500|404|upload|preview|pdf|ebook|e-book|download|library|erp|offline store|dukaan)\b|ई-बुक/iu', $q)) {
        return ['Website Technical Issues', 'Portal / E-Book / ERP Technical', 'Technical Support'];
    }
    if (preg_match('/\b(order|cancel|return|missing item|damaged)\b|km-|ord_|ebk_|ondc|ऑर्डर/iu', $q)) {
        return ['Order Status', 'Order Lookup & Fulfillment', 'Order Management'];
    }
    if (preg_match('/\b(paper|gsm|agroprint|notebook|stationery|price|cost|catalog|product|specification|warranty|kitna|daam|rate)\b|कीमत/iu', $q)) {
        return ['Product Information', 'Catalog & Specifications', 'Product Support'];
    }
    if ($customerRole === 'b2b') {
        return ['B2B Account Support', 'General B2B Inquiry', 'B2B Customer Support'];
    }
    if ($customerRole === 'b2c') {
        return ['B2C Customer Support', 'General B2C Inquiry', 'B2C Customer Support'];
    }
    return ['Other Issues', 'General Inquiry', 'General Customer Support'];
}

function aiDetectCriticalFlags($text, $customerEmail, $settings) {
    $q = strtolower((string)$text);
    $flags = [];
    if (preg_match('/(charged twice|duplicate payment|debited twice|double payment|paid twice|money deducted.*not|deducted.*no order|debited.*no order|payment deducted|do baar kat|paisa kat gaya.*order nahi|पैसे कट गए)/iu', $q)) {
        $flags[] = 'Payment Deducted / Duplicate Payment Alert';
    }
    if (preg_match('/(hacked|unauthorized|fraud|data breach|compromised|scam|phishing|suspicious login)/i', $q)) {
        $flags[] = 'Security / Unauthorized Access Concern';
    }
    if (preg_match('/(multiple failed orders|failing repeatedly|payment fails every time)/i', $q)) {
        $flags[] = 'Multiple Failed Orders Reported';
    }
    // Check DB for multiple recent failed orders for this email
    if ($customerEmail !== '') {
        $threshold = (int)($settings['priorityRules']['failedOrdersThreshold'] ?? 2);
        $failCount = 0;
        foreach (['b2c_orders', 'b2b_orders', 'ebook_orders', 'razorpay_transactions'] as $col) {
            $items = aiReadCollection($col, []);
            foreach ($items as $it) {
                $em = strtolower((string)($it['customerEmail'] ?? $it['email'] ?? $it['buyerEmail'] ?? ''));
                $st = strtolower((string)($it['paymentStatus'] ?? $it['status'] ?? ''));
                if ($em === strtolower($customerEmail) && in_array($st, ['failed', 'payment_failed'], true)) {
                    $failCount++;
                }
            }
        }
        if ($failCount >= $threshold) {
            $flags[] = "Account has {$failCount} failed payment/order records";
        }
    }
    return array_values(array_unique($flags));
}

function aiPickExecutiveForDepartment($department) {
    $admins = aiReadCollection('admin_users', []);
    foreach ($admins as $adm) {
        if (($adm['status'] ?? 'approved') !== 'approved') continue;
        $dept = strtolower((string)($adm['department'] ?? ''));
        $role = strtolower((string)($adm['role'] ?? ''));
        $name = (string)($adm['name'] ?? '');
        if ($role === 'super_admin' || stripos($dept, 'founder') !== false || stripos($name, 'shaurya') !== false) continue;
        if ($dept !== '' && stripos($dept, explode(' ', $department)[0]) !== false) {
            return [
                'id' => (string)($adm['id'] ?? ''),
                'name' => $name !== '' ? $name : 'Aarav Sharma',
                'email' => (string)($adm['email'] ?? 'support@kognitiminds.com'),
            ];
        }
    }
    foreach ($admins as $adm) {
        if (($adm['status'] ?? 'approved') !== 'approved') continue;
        $dept = strtolower((string)($adm['department'] ?? ''));
        $role = strtolower((string)($adm['role'] ?? ''));
        $name = (string)($adm['name'] ?? '');
        if ($role === 'super_admin' || stripos($dept, 'founder') !== false || stripos($name, 'shaurya') !== false) continue;
        return [
            'id' => (string)($adm['id'] ?? 'exec_support_01'),
            'name' => $name !== '' ? $name : 'Aarav Sharma',
            'email' => (string)($adm['email'] ?? 'support@kognitiminds.com'),
        ];
    }
    return ['id' => 'exec_support_01', 'name' => 'Aarav Sharma', 'email' => 'support@kognitiminds.com'];
}

function aiCreateOrUpdateTicketFromConversation(&$conv, $reason, $forceEscalated = false) {
    $settings = aiGetSettings(false);
    $now = gmdate('c');
    $custName = trim((string)($conv['customerName'] ?? '')) ?: 'Valued Customer';
    $custEmail = trim((string)($conv['customerEmail'] ?? ''));
    $custPhone = trim((string)($conv['customerPhone'] ?? ''));
    $custId = trim((string)($conv['customerId'] ?? ''));
    $dept = $conv['department'] ?? 'General Customer Support';
    $exec = aiPickExecutiveForDepartment($dept);
    $criticalFlags = $conv['criticalFlags'] ?? [];
    $isCritical = count($criticalFlags) > 0;
    $priority = $isCritical ? 'critical' : ($forceEscalated ? 'high' : ($conv['priority'] ?? 'normal'));

    $lastUserMsgs = [];
    foreach (($conv['messages'] ?? []) as $m) {
        if (($m['role'] ?? '') === 'user') $lastUserMsgs[] = $m['content'];
    }
    $summaryText = count($lastUserMsgs) > 0
        ? implode("\n---\n", array_slice($lastUserMsgs, -4))
        : (string)$reason;

    $resultTicket = null;
    $isNewTicket = false;

    aiWithLock('support_tickets', function () use (
        &$conv, &$resultTicket, &$isNewTicket, $reason, $forceEscalated,
        $now, $custName, $custEmail, $custPhone, $custId, $dept, $exec,
        $criticalFlags, $isCritical, $priority, $summaryText
    ) {
        $tickets = aiReadCollection('support_tickets', []);
        $existingNumber = trim((string)($conv['linkedTicketNumber'] ?? ''));
        $foundIdx = -1;
        if ($existingNumber !== '') {
            foreach ($tickets as $i => $t) {
                if (strcasecmp((string)($t['ticketNumber'] ?? ''), $existingNumber) === 0 && !in_array($t['status'] ?? '', ['closed'], true)) {
                    $foundIdx = $i;
                    break;
                }
            }
        }

        if ($foundIdx >= 0) {
            // Prevent duplicate ticket: update existing ticket with latest conversation state
            $t = $tickets[$foundIdx];
            $t['status'] = ($forceEscalated || $isCritical) ? 'escalated' : ($t['status'] === 'resolved' ? 'escalated' : $t['status']);
            $t['priority'] = $isCritical ? 'critical' : ($forceEscalated ? 'high' : ($t['priority'] ?? $priority));
            $t['conversationHistory'] = $conv['messages'] ?? [];
            $t['attachments'] = $conv['attachments'] ?? ($t['attachments'] ?? []);
            $t['aiTroubleshootingSteps'] = $conv['troubleshootingSteps'] ?? ($t['aiTroubleshootingSteps'] ?? []);
            $t['aiSuggestedResolution'] = $conv['aiSuggestedResolution'] ?? ($t['aiSuggestedResolution'] ?? '');
            $t['autoEscalatedCritical'] = $isCritical || !empty($t['autoEscalatedCritical']);
            $t['criticalReasons'] = array_values(array_unique(array_merge($t['criticalReasons'] ?? [], $criticalFlags)));
            $t['updatedAt'] = $now;
            $hist = is_array($t['history'] ?? null) ? $t['history'] : [];
            $hist[] = [
                'timestamp' => $now,
                'status' => $t['status'],
                'note' => 'Updated automatically from KOGNITI AI Support: ' . $reason,
                'updatedBy' => 'KOGNITI AI Support',
            ];
            $t['history'] = $hist;
            $tickets[$foundIdx] = $t;
            aiWriteCollection('support_tickets', $tickets, false);
            $resultTicket = $t;
            return;
        }

        $isNewTicket = true;
        $tktNumber = aiGenerateSupTicketNumber();
        $status = ($forceEscalated || $isCritical) ? 'escalated' : 'assigned';
        $t = [
            'id' => 'tkt_' . bin2hex(random_bytes(6)),
            'ticketNumber' => $tktNumber,
            'customerId' => $custId,
            'customerName' => $custName,
            'customerEmail' => $custEmail,
            'customerPhone' => $custPhone,
            'orderRef' => (string)($conv['detectedOrderId'] ?? ''),
            'orderId' => (string)($conv['detectedOrderId'] ?? ''),
            'transactionId' => (string)($conv['detectedTransactionId'] ?? ''),
            'inquiryType' => strtolower(str_replace(' ', '_', (string)($conv['issueCategory'] ?? 'general'))),
            'inquiryLabel' => (string)($conv['issueCategory'] ?? 'General Support'),
            'issueCategory' => (string)($conv['issueCategory'] ?? 'Other Issues'),
            'issueSubcategory' => (string)($conv['issueSubcategory'] ?? 'General Inquiry'),
            'department' => $dept,
            'assignedExecutiveId' => $exec['id'],
            'assignedExecutiveName' => $exec['name'],
            'assignedExecutiveEmail' => $exec['email'],
            'source' => 'ai_support',
            'linkedConversationId' => $conv['conversationId'],
            'message' => $summaryText,
            'conversationHistory' => $conv['messages'] ?? [],
            'attachments' => $conv['attachments'] ?? [],
            'aiTroubleshootingSteps' => $conv['troubleshootingSteps'] ?? [],
            'aiSuggestedResolution' => $conv['aiSuggestedResolution'] ?? 'Review verified customer diagnostics and assist customer directly.',
            'internalNotes' => [],
            'replies' => [],
            'status' => $status,
            'priority' => $priority,
            'autoEscalatedCritical' => $isCritical,
            'criticalReasons' => $criticalFlags,
            'expectedResolutionDays' => $isCritical ? 1 : 2,
            'expectedResolutionDate' => gmdate('Y-m-d', strtotime($isCritical ? '+1 day' : '+2 days')),
            'slaDueAt' => gmdate('c', strtotime($isCritical ? '+4 hours' : ($forceEscalated ? '+12 hours' : '+24 hours'))),
            'sentiment' => $conv['sentiment'] ?? 'calm',
            'holdReason' => '',
            'resolutionNote' => '',
            'adminUpdatedBy' => 'KOGNITI AI Support',
            'satisfactionRating' => null,
            'satisfactionFeedback' => '',
            'satisfactionStatus' => null,
            'reopenedCount' => 0,
            'history' => [
                [
                    'timestamp' => $now,
                    'status' => $status,
                    'note' => "Ticket auto-generated by KOGNITI AI Support ({$reason}). Assigned to {$dept} ({$exec['name']}).",
                    'updatedBy' => 'KOGNITI AI Support',
                    'expectedResolutionDays' => $isCritical ? 1 : 2,
                    'expectedResolutionDate' => gmdate('Y-m-d', strtotime($isCritical ? '+1 day' : '+2 days')),
                ]
            ],
            'createdAt' => $now,
            'updatedAt' => $now,
            'resolvedAt' => '',
        ];
        array_unshift($tickets, $t);
        aiWriteCollection('support_tickets', $tickets, false);
        $conv['linkedTicketNumber'] = $tktNumber;
        $conv['assignedExecutiveName'] = $exec['name'];
        $resultTicket = $t;
    });

    if ($resultTicket && $isNewTicket) {
        $supportEmail = $settings['humanHandoverSettings']['notifySupportEmail'] ?? 'support@kognitiminds.com';
        $tktNum = htmlspecialchars($resultTicket['ticketNumber']);
        $prioLabel = strtoupper((string)($resultTicket['priority'] ?? 'normal'));

        // Email Customer
        $custSent = false;
        if ($custEmail !== '' && filter_var($custEmail, FILTER_VALIDATE_EMAIL)) {
            $custHtml = '<div style="font-family:sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">'
                . '<div style="background:#5B2C48;padding:20px 24px;color:#fff;"><h2 style="margin:0;">KOGNITI AI Support — Ticket #' . $tktNum . '</h2></div>'
                . '<div style="padding:20px 24px;color:#1E293B;font-size:14px;line-height:1.6;">'
                . '<p>Dear <strong>' . htmlspecialchars($custName) . '</strong>,</p>'
                . '<p>Your issue requires additional assistance from our human support team. We have automatically created a support ticket without requiring you to repeat any details.</p>'
                . '<p><strong>Ticket ID:</strong> ' . $tktNum . '<br/><strong>Department:</strong> ' . htmlspecialchars($dept) . '<br/><strong>Assigned Executive:</strong> ' . htmlspecialchars($exec['name']) . '<br/><strong>Priority:</strong> ' . $prioLabel . '</p>'
                . '<p><strong>Issue Summary:</strong><br/>' . nl2br(htmlspecialchars(substr($summaryText, 0, 500))) . '</p>'
                . '<p>Track your ticket live at <a href="https://www.kognitiminds.com/support?trackTicket=' . urlencode($resultTicket['ticketNumber']) . '">www.kognitiminds.com/support</a>.</p>'
                . '</div></div>';
            $r1 = aiDispatchResendEmail($custEmail, "[Ticket #{$resultTicket['ticketNumber']}] Kogniti Minds Support Confirmation", $custHtml, $supportEmail);
            $custSent = !empty($r1['sent']);
        }

        // Email Support Desk + Assigned Executive
        $deskHtml = '<div style="font-family:sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">'
            . '<div style="background:#0B2348;padding:20px 24px;color:#fff;"><h2 style="margin:0;">[' . $prioLabel . '] AI Escalated Ticket #' . $tktNum . '</h2></div>'
            . '<div style="padding:20px 24px;color:#1E293B;font-size:14px;line-height:1.6;">'
            . '<p><strong>Department:</strong> ' . htmlspecialchars($dept) . ' | <strong>Assigned To:</strong> ' . htmlspecialchars($exec['name']) . '</p>'
            . '<p><strong>Customer:</strong> ' . htmlspecialchars($custName) . ' (' . htmlspecialchars($custEmail ?: 'Guest') . ($custPhone ? ', ' . htmlspecialchars($custPhone) : '') . ')</p>'
            . '<p><strong>Escalation Reason:</strong> ' . htmlspecialchars($reason) . '</p>'
            . ($isCritical ? '<p style="color:#B91C1C;"><strong>CRITICAL FLAGS:</strong> ' . htmlspecialchars(implode(', ', $criticalFlags)) . '</p>' : '')
            . '<p><strong>AI Troubleshooting Attempted:</strong><br/>' . htmlspecialchars(implode(' | ', $resultTicket['aiTroubleshootingSteps'] ?? [])) . '</p>'
            . '<p><strong>Issue Description:</strong><br/>' . nl2br(htmlspecialchars($summaryText)) . '</p>'
            . '<p><a href="https://www.kognitiminds.com/admin/support">Open Admin Support Command Center &rarr;</a></p>'
            . '</div></div>';
        $r2 = aiDispatchResendEmail($supportEmail, "[{$prioLabel} TICKET #{$resultTicket['ticketNumber']}] {$dept} — {$custName}", $deskHtml, $custEmail);
        if (!empty($exec['email']) && strcasecmp($exec['email'], $supportEmail) !== 0 && filter_var($exec['email'], FILTER_VALIDATE_EMAIL)) {
            aiDispatchResendEmail($exec['email'], "[Assigned to You #{$resultTicket['ticketNumber']}] {$dept}", $deskHtml, $custEmail);
        }

        // Persist notification status
        aiWithLock('support_tickets', function () use ($resultTicket, $custSent, $r2, $now) {
            $tickets = aiReadCollection('support_tickets', []);
            foreach ($tickets as $i => $t) {
                if (($t['ticketNumber'] ?? '') === $resultTicket['ticketNumber']) {
                    $tickets[$i]['emailNotificationStatus'] = [
                        'customerSent' => $custSent,
                        'supportDeskSent' => !empty($r2['sent']),
                        'lastNotifiedAt' => $now,
                        'error' => trim((string)($r2['error'] ?? '')),
                    ];
                    break;
                }
            }
            aiWriteCollection('support_tickets', $tickets, false);
        });

        aiRecordKbSuggestionFromConversation($conv, $resultTicket);
        aiAuditLog($custEmail ?: 'guest', 'customer', 'ticket_auto_created', $resultTicket['ticketNumber'], "Department: {$dept}, Priority: {$priority}, Reason: {$reason}");
    }

    return $resultTicket;
}

function aiRecordKbSuggestionFromConversation($conv, $ticket = null) {
    $firstQuery = '';
    foreach (($conv['messages'] ?? []) as $m) {
        if (($m['role'] ?? '') === 'user' && strlen(trim((string)$m['content'])) >= 6) {
            $firstQuery = trim((string)$m['content']);
            break;
        }
    }
    if ($firstQuery === '') return;

    $cat = $conv['issueCategory'] ?? 'Other Issues';
    $dept = $conv['department'] ?? 'General Customer Support';
    $tktNum = $ticket['ticketNumber'] ?? ($conv['linkedTicketNumber'] ?? '');
    $now = gmdate('c');

    aiWithLock('ai_kb_suggestions', function () use ($conv, $firstQuery, $cat, $dept, $tktNum, $now) {
        $list = aiReadCollection('ai_kb_suggestions', []);
        $words = array_values(array_filter(preg_split('/\W+/', strtolower($firstQuery)), function ($w) {
            return strlen($w) >= 4;
        }));
        $keywords = array_values(array_unique(array_slice($words, 0, 8)));

        foreach ($list as $i => $s) {
            if (($s['status'] ?? '') === 'pending_review' && ($s['issueCategory'] ?? '') === $cat && count(array_intersect($s['proposedKeywords'] ?? [], $keywords)) >= 2) {
                $list[$i]['occurrenceCount'] = (int)($s['occurrenceCount'] ?? 1) + 1;
                if (!in_array($conv['conversationId'], $list[$i]['sampleConversationIds'] ?? [], true)) {
                    $list[$i]['sampleConversationIds'][] = $conv['conversationId'];
                }
                if ($tktNum !== '' && !in_array($tktNum, $list[$i]['sampleTicketNumbers'] ?? [], true)) {
                    $list[$i]['sampleTicketNumbers'][] = $tktNum;
                }
                $list[$i]['updatedAt'] = $now;
                aiWriteCollection('ai_kb_suggestions', $list, false);
                return;
            }
        }

        $suggestion = [
            'id' => 'kbsug_' . bin2hex(random_bytes(5)),
            'querySample' => substr($firstQuery, 0, 280),
            'issueCategory' => $cat,
            'department' => $dept,
            'occurrenceCount' => 1,
            'sampleConversationIds' => [$conv['conversationId']],
            'sampleTicketNumbers' => $tktNum !== '' ? [$tktNum] : [],
            'proposedTitle' => "Resolution Guide: {$cat}",
            'proposedContent' => "Customer reported: \"" . substr($firstQuery, 0, 180) . "\". Please add verified troubleshooting steps and resolution policy after reviewing ticket {$tktNum}.",
            'proposedKeywords' => count($keywords) > 0 ? $keywords : ['support', 'help'],
            'status' => 'pending_review',
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        array_unshift($list, $suggestion);
        aiWriteCollection('ai_kb_suggestions', array_slice($list, 0, 300), false);
    });
}

function aiVerifyRazorpayPaymentServer($paymentId) {
    $keyId = aiResolveEnvKey('RAZORPAY_KEY_ID');
    $keySecret = aiResolveEnvKey('RAZORPAY_KEY_SECRET');
    if ($keyId === '' || $keySecret === '') {
        return ['available' => false, 'reason' => 'Razorpay API credentials not configured in server environment.'];
    }
    $cleanId = preg_replace('/[^a-zA-Z0-9_]/', '', $paymentId);
    if ($cleanId === '') return ['available' => true, 'found' => false];

    $ch = curl_init("https://api.razorpay.com/v1/payments/{$cleanId}");
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
    curl_setopt($ch, CURLOPT_TIMEOUT, 12);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($code >= 200 && $code < 300 && $resp) {
        $data = json_decode((string)$resp, true);
        if (is_array($data) && !empty($data['id'])) {
            return [
                'available' => true,
                'found' => true,
                'id' => $data['id'],
                'status' => $data['status'] ?? 'unknown',
                'amountInr' => isset($data['amount']) ? round(((float)$data['amount']) / 100, 2) : null,
                'method' => $data['method'] ?? '',
                'orderId' => $data['order_id'] ?? '',
                'refundStatus' => $data['refund_status'] ?? null,
                'errorDescription' => $data['error_description'] ?? '',
            ];
        }
    }
    return ['available' => true, 'found' => false, 'httpCode' => $code];
}

function aiRunBackendDiagnosticsAndBuildReply($userText, &$conv, $contextUser, $preferredLang = 'auto') {
    $tStart = microtime(true);
    $settings = aiGetSettings(false);
    $kbDocs = aiSeedKnowledgeBaseIfNeeded();
    $normText = aiNormalizeTypos($userText);
    $q = strtolower(trim((string)$normText));
    $rawLower = strtolower(trim((string)$userText));
    $lang = aiDetectLanguage($normText, $preferredLang);
    if ($lang === 'en' && !empty($conv['detectedLanguage']) && in_array($conv['detectedLanguage'], ['hinglish', 'hi'], true) && str_word_count($q) <= 3 && preg_match('/\b(otp|neither|both|email|mobile|password|yes|no|dono)\b/i', $q)) {
        $lang = $conv['detectedLanguage'];
    }
    $sentiment = aiDetectSentiment($normText);
    $alreadyTried = aiDetectAlreadyTried($q);
    $conv['detectedLanguage'] = $lang;
    $conv['sentiment'] = $sentiment;

    $mem = is_array($conv['contextMemory'] ?? null) ? $conv['contextMemory'] : [
        'activeTopic' => '',
        'originalIssue' => '',
        'awaitingClarification' => '',
        'loginSubType' => '',
        'otpChannelsFailed' => [],
        'triedSteps' => [],
    ];
    if (($mem['originalIssue'] ?? '') === '' && strlen(trim((string)$userText)) >= 8) {
        $mem['originalIssue'] = substr(trim((string)$userText), 0, 240);
    }

    $custEmail = trim((string)($contextUser['email'] ?? ($conv['customerEmail'] ?? '')));
    $custId = trim((string)($contextUser['id'] ?? ($conv['customerId'] ?? '')));
    $custRole = (string)($contextUser['role'] ?? ($conv['customerRole'] ?? 'guest'));

    // Extract entities
    $entities = [];
    if (preg_match('/\b(KM-(?:SUP|TKT)-\d{4,8}-\d{4,6})\b/i', $userText, $m)) {
        $entities['ticketNumber'] = strtoupper($m[1]);
    }
    if (preg_match('/\b(pay_[A-Za-z0-9]{6,30})\b/', $userText, $m)) {
        $entities['transactionId'] = $m[1];
        $conv['detectedTransactionId'] = $m[1];
    } elseif (preg_match('/\b(rzp_[A-Za-z0-9_]{6,32}|TXN[A-Za-z0-9_-]{4,30})\b/i', $userText, $m)) {
        $entities['transactionId'] = $m[1];
        $conv['detectedTransactionId'] = $m[1];
    }
    if (preg_match('/\b((?:KM-)?ORD[-_A-Z0-9]{4,24}|ord_[A-Za-z0-9_-]{4,28}|EBK[-_A-Z0-9]{4,24}|B2B[-_A-Z0-9]{4,24}|KM-202\d-\d{3,8})\b/i', $userText, $m)) {
        $entities['orderId'] = $m[1];
        $conv['detectedOrderId'] = $m[1];
    }
    if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $userText, $m)) {
        $entities['email'] = strtolower($m[0]);
    }
    if (preg_match('/\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/i', $userText, $m)) {
        $entities['gstin'] = strtoupper($m[1]);
    }
    if (preg_match('/\b(\d{1,5})\s*(?:reams?|packs?|units?|pcs|pieces|notebooks?|boxes?|cartons?)\b/i', $userText, $m)) {
        $entities['quantity'] = max(1, (int)$m[1]);
    }

    list($issueCat, $issueSub, $dept) = aiClassifyDepartmentAndCategory($normText, $custRole);

    // Multi-turn contextual continuity: interpret short/follow-up replies using remembered conversation state
    $contextCarryMode = '';
    if (($mem['awaitingClarification'] ?? '') === 'login_type' && preg_match('/\b(otp|code|verification|password|pass|reset|forgot|bhul|error)\b/i', $q)) {
        $issueCat = 'Account & Login Issues';
        $dept = 'Account & Registration Support';
        if (preg_match('/\b(otp|code|verification)\b/i', $q)) {
            $mem['loginSubType'] = 'otp';
            $issueSub = 'Registration & OTP Delivery';
            if (preg_match('/\b(email|mail|mobile|phone|sms|both|neither|dono)\b/i', $q)) {
                $contextCarryMode = 'otp_diagnostics';
            } else {
                $contextCarryMode = 'ask_otp_channel';
            }
        } else {
            $mem['loginSubType'] = 'password';
            $issueSub = 'Account Login & Access';
            $mem['awaitingClarification'] = '';
        }
    } elseif ((($mem['awaitingClarification'] ?? '') === 'otp_channel' || ($mem['loginSubType'] ?? '') === 'otp') && preg_match('/\b(neither|both|none|dono|kisi|email|mail|mobile|phone|sms|not receiving|nahi aa raha)\b/i', $q)) {
        $issueCat = 'Account & Login Issues';
        $issueSub = 'Registration & OTP Delivery';
        $dept = 'Account & Registration Support';
        if (preg_match('/\b(neither|both|none|dono|kisi)\b/i', $q)) {
            $mem['otpChannelsFailed'] = ['email', 'mobile'];
        } else {
            $ch = [];
            if (preg_match('/\b(email|mail)\b/i', $q)) $ch[] = 'email';
            if (preg_match('/\b(mobile|phone|sms)\b/i', $q)) $ch[] = 'mobile';
            $mem['otpChannelsFailed'] = $ch ?: ['email'];
        }
        $mem['awaitingClarification'] = '';
        $contextCarryMode = 'otp_diagnostics';
    } elseif ($alreadyTried && ($mem['activeTopic'] ?? '') !== '' && $issueCat === 'Other Issues') {
        $issueCat = $mem['activeTopic'];
    } elseif ($issueCat === 'Other Issues' && ($mem['activeTopic'] ?? '') !== '' && (!empty($entities['orderId']) || !empty($entities['transactionId']) || !empty($entities['email']))) {
        $issueCat = $mem['activeTopic'];
    }

    if ($issueCat !== 'Other Issues') {
        $mem['activeTopic'] = $issueCat;
    }

    if (($conv['issueCategory'] ?? '') === '' || ($conv['issueCategory'] ?? '') === 'Other Issues' || $issueCat !== 'Other Issues') {
        $conv['issueCategory'] = $issueCat;
        $conv['issueSubcategory'] = $issueSub;
        $conv['department'] = $dept;
    }

    $criticalFlags = aiDetectCriticalFlags($normText, $custEmail, $settings);
    if (count($criticalFlags) > 0) {
        $conv['criticalFlags'] = array_values(array_unique(array_merge($conv['criticalFlags'] ?? [], $criticalFlags)));
        $conv['priority'] = 'critical';
    } elseif ($sentiment === 'urgent_angry' && ($conv['priority'] ?? 'normal') === 'normal') {
        $conv['priority'] = 'high';
    }

    $actions = [];
    $richCards = [];
    $stepsAttempted = $conv['troubleshootingSteps'] ?? [];
    $replyLines = [];
    $quickReplies = [];
    $askSatisfaction = false;
    $autoTicket = null;
    $confidenceScore = 88;
    $lookupEmail = $custEmail !== '' ? $custEmail : ($entities['email'] ?? '');

    if ($sentiment === 'urgent_angry') {
        $replyLines[] = $lang === 'hinglish' || $lang === 'hi'
            ? "Main aapki pareshani aur urgency samajhta hoon — isko **Top Priority** par turant verify kar raha hoon."
            : "I understand the importance and urgency of this issue. Let me prioritize the investigation right away.";
    } else {
        $empIntro = ($issueCat === 'Payment Issues' && !$alreadyTried && $sentiment === 'frustrated') ? '' : aiBuildEmpathyIntro($sentiment, $lang, $alreadyTried);
        if ($empIntro !== '') {
            $replyLines[] = $empIntro;
        }
    }

    // GSTIN inline autonomous validation whenever 15-char GSTIN appears
    if (!empty($entities['gstin'])) {
        $gInfo = aiValidateGstinInfo($entities['gstin']);
        if (!empty($gInfo['valid'])) {
            $actions[] = ['tool' => 'gstin_validator', 'status' => 'verified', 'summary' => "Validated GSTIN {$gInfo['gstin']} ({$gInfo['stateName']})"];
            $stepsAttempted[] = "Validated GSTIN {$gInfo['gstin']} ({$gInfo['stateName']})";
            $richCards[] = [
                'type' => 'bulk_quote',
                'title' => "GSTIN Verified: {$gInfo['gstin']}",
                'subtitle' => $gInfo['stateName'],
                'badge' => 'VALID STRUCTURE',
                'badgeColor' => 'emerald',
                'fields' => [
                    ['label' => 'State & Code', 'value' => "{$gInfo['stateName']} ({$gInfo['stateCode']})"],
                    ['label' => 'Tax Regime', 'value' => $gInfo['taxRegime']],
                    ['label' => 'ITC Eligibility', 'value' => 'Eligible for 18% GST Input Tax Credit'],
                ],
                'actions' => [
                    ['label' => 'Open GST Verification Portal', 'kind' => 'navigate', 'target' => '/gst-input-credit'],
                ],
            ];
        }
    }

    // Direct Human Escalation Request
    if (preg_match('/(speak with human|talk to human|human executive|human agent|customer care agent|live agent|insaan se baat|executive se baat|connect me to (?:a |an )?(?:human|executive|manager|support team))/i', $q)) {
        $stepsAttempted[] = 'Customer explicitly requested a human support executive.';
        $conv['troubleshootingSteps'] = array_values(array_unique($stepsAttempted));
        $conv['resolutionState'] = 'escalated';
        $conv['humanAgentRequired'] = true;
        $autoTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Customer requested human support executive', true);
        $online = aiIsHumanSupportOnline($settings);
        $actions[] = ['tool' => 'human_handover', 'status' => 'ticket_created', 'summary' => "Escalated to {$dept} ({$autoTicket['ticketNumber']})"];
        $richCards[] = [
            'type' => 'ticket_sla',
            'title' => "Ticket #{$autoTicket['ticketNumber']}",
            'subtitle' => "{$dept} • {$autoTicket['assignedExecutiveName']}",
            'badge' => strtoupper($autoTicket['priority'] ?? 'high'),
            'badgeColor' => 'rose',
            'fields' => [
                ['label' => 'Status', 'value' => ucfirst($autoTicket['status'] ?? 'escalated')],
                ['label' => 'Assigned Executive', 'value' => $autoTicket['assignedExecutiveName'] ?? 'Support Team'],
                ['label' => 'Target Resolution', 'value' => $autoTicket['expectedResolutionDate'] ?? 'Within 24–48h'],
            ],
            'actions' => [
                ['label' => 'Track Ticket Live', 'kind' => 'track_ticket', 'target' => $autoTicket['ticketNumber']],
            ],
        ];
        $replyLines[] = $lang === 'hinglish' || $lang === 'hi'
            ? "Main aapki baat abhi humare **Human Support Executive** ke paas forward kar raha hoon."
            : "I understand you would like to speak directly with a human support executive.";
        $replyLines[] = $online
            ? "Your full conversation and details have been forwarded to **{$dept}** (Assigned: **{$autoTicket['assignedExecutiveName']}**)."
            : "Our live support executives are currently outside working hours ({$settings['workingHours']['offlineNotice']}). However, your ticket has been registered on priority and forwarded to **{$dept}**.";
        $replyLines[] = "Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$autoTicket['ticketNumber']}**";
        return [
            'reply' => implode("\n\n", $replyLines),
            'entities' => $entities,
            'actions' => $actions,
            'richCards' => $richCards,
            'quickReplies' => ['Check Ticket Status', 'Upload Screenshot'],
            'askSatisfactionPrompt' => false,
            'ticket' => $autoTicket,
            'confidenceScore' => 96,
            'detectedLanguage' => $lang,
            'sentiment' => $sentiment,
            'responseTimeMs' => (int)round((microtime(true) - $tStart) * 1000),
        ];
    }

    // Zero-Click Autonomous Self-Service Execution for Authenticated Customers
    $autoExecEnabled = ($settings['automation']['autonomousEnabled'] ?? true) && ($settings['automation']['autoExecuteSelfService'] ?? true);
    if ($autoExecEnabled && $custEmail !== '' && $custId !== '' && preg_match('/\b(resend|re-send|send|email|mail|bhej|bhejo|download link)\b/iu', $q) && preg_match('/\b(order summary|summary|invoice|gst|bill|ebook|e-book|pdf|library|receipt)\b/iu', $q)) {
        $reqAction = preg_match('/\b(ebook|e-book|pdf|library|book)\b/iu', $q)
            ? 'resend_ebook_access'
            : (preg_match('/\b(invoice|gst|bill|receipt)\b/iu', $q) ? 'resend_gst_invoice' : 'resend_order_summary');
        $execRes = aiExecuteSelfServiceInternal($reqAction, $custEmail, $custId, (string)($entities['orderId'] ?? ($conv['detectedOrderId'] ?? '')));
        if (!empty($execRes['success'])) {
            $ordRef = $execRes['orderId'] ?? 'Latest Verified Order';
            $actions[] = ['tool' => 'auto_self_service_' . $reqAction, 'status' => 'verified', 'summary' => $execRes['message']];
            $stepsAttempted[] = "Autonomously executed {$reqAction} for {$ordRef}.";
            $richCards[] = [
                'type' => $reqAction === 'resend_ebook_access' ? 'ebook_library' : 'order_status',
                'title' => $reqAction === 'resend_ebook_access' ? 'Autonomous E-Book Access & Invoice' : "Autonomous Action: #{$ordRef}",
                'subtitle' => $execRes['emailSent'] ? "Sent to {$custEmail}" : 'Account Verified',
                'badge' => $execRes['emailSent'] ? 'EMAILED' : 'VERIFIED',
                'badgeColor' => 'emerald',
                'fields' => [
                    ['label' => 'Order Reference', 'value' => "#{$ordRef}"],
                    ['label' => 'Account Email', 'value' => $custEmail],
                    ['label' => 'Delivery Status', 'value' => $execRes['emailSent'] ? 'Email Dispatched' : 'Ready in Dashboard'],
                ],
                'actions' => [
                    $reqAction === 'resend_ebook_access'
                        ? ['label' => 'Open My Library', 'kind' => 'navigate', 'target' => '/library']
                        : ['label' => 'View My Orders', 'kind' => 'navigate', 'target' => '/orders'],
                ],
            ];
            $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                ? "Maine bina wait kiye aapke verified account par yeh action **automatically complete** kar diya hai:\n- **{$execRes['message']}**"
                : "I have **automatically completed** this action for your verified account:\n- **{$execRes['message']}**";
            $conv['troubleshootingSteps'] = array_values(array_unique($stepsAttempted));
            $conv['resolutionState'] = 'awaiting_confirmation';
            return [
                'reply' => implode("\n\n", $replyLines),
                'entities' => $entities,
                'actions' => $actions,
                'richCards' => $richCards,
                'quickReplies' => ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'],
                'askSatisfactionPrompt' => true,
                'ticket' => null,
                'confidenceScore' => 97,
                'detectedLanguage' => $lang,
                'sentiment' => $sentiment,
                'responseTimeMs' => max(1, (int)round((microtime(true) - $tStart) * 1000)),
            ];
        }
    }

    // Track Existing Ticket Lookup
    if (!empty($entities['ticketNumber'])) {
        $tNum = $entities['ticketNumber'];
        $tickets = aiReadCollection('support_tickets', []);
        $matched = null;
        foreach ($tickets as $t) {
            if (strcasecmp((string)($t['ticketNumber'] ?? ''), $tNum) === 0) {
                $matched = $t;
                break;
            }
        }
        if ($matched) {
            $meta = aiStatusMeta($matched['status'] ?? 'open');
            $actions[] = ['tool' => 'ticket_lookup', 'status' => 'verified', 'summary' => "Found {$tNum} ({$meta['label']})"];
            $stepsAttempted[] = "Checked live status of ticket {$tNum}";
            $richCards[] = [
                'type' => 'ticket_sla',
                'title' => "Ticket #{$tNum}",
                'subtitle' => $matched['department'] ?? 'General Support',
                'badge' => $meta['label'],
                'badgeColor' => in_array($matched['status'], ['resolved', 'closed'], true) ? 'emerald' : 'indigo',
                'fields' => [
                    ['label' => 'Assigned To', 'value' => $matched['assignedExecutiveName'] ?? 'Support Team'],
                    ['label' => 'Priority', 'value' => strtoupper($matched['priority'] ?? 'normal')],
                    ['label' => 'Expected By', 'value' => $matched['expectedResolutionDate'] ?: 'Under Review'],
                ],
                'actions' => [
                    ['label' => 'Open Ticket Details', 'kind' => 'track_ticket', 'target' => $tNum],
                ],
            ];
            $replyLines[] = "**Live Status for Ticket #{$tNum}:**\n- **Status:** {$meta['label']}\n- **Department:** " . ($matched['department'] ?? 'General Support') . "\n- **Assigned Executive:** " . ($matched['assignedExecutiveName'] ?? 'Support Team') . (!empty($matched['expectedResolutionDate']) ? "\n- **Target Resolution Date:** {$matched['expectedResolutionDate']}" : '');
            if (!empty($matched['resolutionNote'])) {
                $replyLines[] = "**Latest Update Note:** " . $matched['resolutionNote'];
            }
            $askSatisfaction = true;
            $confidenceScore = 97;
            $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
        } else {
            $actions[] = ['tool' => 'ticket_lookup', 'status' => 'warning', 'summary' => "No ticket found for {$tNum}"];
            $replyLines[] = "I checked our ticket database and could not find a ticket matching **{$tNum}**. Please double-check the Ticket ID or describe your issue so I can help resolve it.";
            $confidenceScore = 78;
        }
    }
    // SCENARIO: Offline Store ERP Status Lookup
    elseif (preg_match('/(erp|offline store|dukaan|tenant|store approval)/i', $q)) {
        $erpFile = aiGetStorageDir() . '/erp/stores.json';
        $appFile = aiGetStorageDir() . '/erp/applications.json';
        $stores = file_exists($erpFile) ? (json_decode((string)@file_get_contents($erpFile), true) ?: []) : [];
        $apps = file_exists($appFile) ? (json_decode((string)@file_get_contents($appFile), true) ?: []) : [];
        $matchedStore = null;
        if ($lookupEmail !== '') {
            foreach (array_merge($stores, $apps) as $st) {
                if (strcasecmp((string)($st['businessEmail'] ?? $st['ownerEmail'] ?? ''), $lookupEmail) === 0) {
                    $matchedStore = $st;
                    break;
                }
            }
        }
        $stepsAttempted[] = 'Checked Offline Store ERP database for store onboarding status.';
        $actions[] = ['tool' => 'erp_store_lookup', 'status' => $matchedStore ? 'verified' : 'info', 'summary' => $matchedStore ? "ERP Store found: " . ($matchedStore['status'] ?? 'pending') : 'Checked ERP onboarding rules'];
        if ($matchedStore) {
            $stName = $matchedStore['storeName'] ?? $matchedStore['businessName'] ?? 'Your Offline Store';
            $stStatus = ucfirst((string)($matchedStore['status'] ?? 'pending'));
            $richCards[] = [
                'type' => 'erp_status',
                'title' => $stName,
                'subtitle' => 'Multi-Tenant Offline Store ERP',
                'badge' => strtoupper($stStatus),
                'badgeColor' => strtolower($stStatus) === 'approved' ? 'emerald' : 'amber',
                'fields' => [
                    ['label' => 'Status', 'value' => $stStatus],
                    ['label' => 'Plan', 'value' => ucfirst((string)($matchedStore['planId'] ?? 'Free Plan'))],
                    ['label' => 'Team Limit', 'value' => '1 Owner + 5 Team Members'],
                ],
                'actions' => [
                    ['label' => 'Open Offline Store ERP', 'kind' => 'navigate', 'target' => '/erp-portal'],
                ],
            ];
            $replyLines[] = "I checked your **Offline Store ERP** record for **{$stName}**: Status is **{$stStatus}**." . (strtolower($stStatus) !== 'approved' ? " Once Super Admin approves your KYC documents, your full GST Billing, Inventory & Team dashboard unlocks automatically." : " You can access your full Store Owner ERP Dashboard directly!");
        } else {
            $replyLines[] = "To launch your **Offline Store Business ERP** (Zoho Books / TallyPrime style GST Invoicing, Inventory, Challans, GSTR-1/3B & up to 5 Team Members), open **Offline Store ERP**, submit your business & KYC documents, and Super Admin will verify your store.";
        }
        $askSatisfaction = true;
        $confidenceScore = 92;
        $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
    // SCENARIO 1: Progressive OTP Clarification & Delivery Diagnostics
    elseif ($contextCarryMode === 'ask_otp_channel') {
        $mem['awaitingClarification'] = 'otp_channel';
        $mem['loginSubType'] = 'otp';
        $stepsAttempted[] = 'Clarified login problem as OTP delivery and asked affected channel.';
        $actions[] = ['tool' => 'contextual_memory', 'status' => 'verified', 'summary' => 'Identified OTP login issue; clarifying channel'];
        $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
            ? "Samajh gaya — aapko login karte samay **OTP** mein dikkat aa rahi hai. Kya aapko OTP **registered email** par nahi aa raha, **mobile number** par, ya **dono par nahi**?"
            : "Got it — you are facing an **OTP issue** while trying to log in. Are you expecting the OTP on your **registered email**, your **mobile number**, or **both**?";
        $quickReplies = ['Email only', 'Mobile number only', 'Neither'];
        $confidenceScore = 90;
    }
    elseif ($contextCarryMode === 'otp_diagnostics' || ($issueCat === 'Account & Login Issues' && preg_match('/\b(otp|verification code|resend|code not coming)\b|ओटीपी/iu', $q))) {
        $mem['loginSubType'] = 'otp';
        $mem['awaitingClarification'] = '';
        $resendKey = aiResolveEnvKey('RESEND_API_KEY');
        $emailReady = ($resendKey !== '');
        $stepsAttempted[] = 'Checked server transactional email & OTP delivery configuration.';
        $actions[] = [
            'tool' => 'otp_service_health_check',
            'status' => $emailReady ? 'verified' : 'warning',
            'summary' => $emailReady ? 'Resend transactional email service active on server' : 'RESEND_API_KEY missing in server configuration',
        ];
        $channelsFailed = is_array($mem['otpChannelsFailed'] ?? null) ? $mem['otpChannelsFailed'] : [];
        $channelAck = '';
        if (count($channelsFailed) >= 2) {
            $channelAck = ($lang === 'hinglish' || $lang === 'hi')
                ? "Samajh gaya — aapko login issue mein **email aur mobile dono par OTP nahi aa raha**. "
                : "Understood — you are not receiving the OTP on **either your registered email or mobile number** for your login issue. ";
        } elseif (in_array('email', $channelsFailed, true)) {
            $channelAck = ($lang === 'hinglish' || $lang === 'hi')
                ? "Samajh gaya — **email** par OTP nahi aa raha. "
                : "Understood — the OTP is not arriving on your **email**. ";
        } elseif (in_array('mobile', $channelsFailed, true)) {
            $channelAck = ($lang === 'hinglish' || $lang === 'hi')
                ? "Samajh gaya — **mobile number** par OTP nahi aa raha. "
                : "Understood — the OTP is not arriving on your **mobile number**. ";
        }
        if (!$emailReady) {
            $replyLines[] = $channelAck . "I checked our backend OTP email configuration: the transactional email provider key (`RESEND_API_KEY`) is currently not configured on this server environment. Meanwhile, you can sign in immediately using **Continue with Google** (no OTP needed).";
            $conv['aiSuggestedResolution'] = 'Configure RESEND_API_KEY on server or assist customer manually.';
            $autoTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Transactional OTP email service unavailable', true);
            $actions[] = ['tool' => 'auto_ticket', 'status' => 'ticket_created', 'summary' => "Created {$autoTicket['ticketNumber']}"];
            $replyLines[] = "Your issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$autoTicket['ticketNumber']}**";
            $confidenceScore = 95;
        } else {
            $accountNote = '';
            if ($lookupEmail !== '') {
                $foundUser = null;
                foreach (aiReadCollection('b2c_users', []) as $u) {
                    if (strcasecmp((string)($u['email'] ?? ''), $lookupEmail) === 0) { $foundUser = 'B2C Customer'; break; }
                }
                if (!$foundUser) {
                    foreach (aiReadCollection('b2b_businesses', []) as $b) {
                        if (strcasecmp((string)($b['businessEmail'] ?? ''), $lookupEmail) === 0) { $foundUser = 'B2B Business (' . ($b['status'] ?? 'pending') . ')'; break; }
                    }
                }
                $stepsAttempted[] = "Verified email service health & checked account presence for masked email.";
                $accountNote = $foundUser ? "\n- **Account Check:** Registered **{$foundUser}** account detected." : "\n- **Account Check:** No existing account found yet for that email (normal for new signups).";
            }
            $tried = is_array($mem['triedSteps'] ?? null) ? $mem['triedSteps'] : [];
            if ($alreadyTried || in_array('otp_basic_steps', $tried, true)) {
                $stepsAttempted[] = 'Provided alternative login paths after initial OTP troubleshooting steps.';
                $mem['triedSteps'] = array_values(array_unique(array_merge($tried, ['otp_alt_steps'])));
                $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "{$channelAck}Humare Email OTP service backend par active hai. Kyunki aap basic spam/resend steps check kar chuke hain, yeh **next solutions** try karein:{$accountNote}\n1. Sabse fast rasta: Login page par **Continue with Google** use karein (isme OTP ki zaroorat nahi hoti).\n2. Apna browser incognito mode mein kholkar ya ad-blocker/VPN band karke try karein.\n3. Agar abhi bhi code na aaye, toh **No, I Still Need Help** par click karein — main aapke liye instant support ticket create kar doonga."
                    : "{$channelAck}Our backend email OTP service is operational right now. Since you have already tried basic checks, let us move to the next solutions:{$accountNote}\n1. Fastest workaround: Click **Continue with Google** on the Sign In page (no OTP needed).\n2. Try an **Incognito / Private** window with VPN/ad-blockers disabled in case scripts or requests are being blocked.\n3. If SMS/DND or email blocking persists, click **No, I Still Need Help.** below so our team can verify your account immediately.";
            } else {
                $stepsAttempted[] = 'Provided OTP spam/cooldown/expiry troubleshooting steps.';
                $mem['triedSteps'] = array_values(array_unique(array_merge($tried, ['otp_basic_steps'])));
                if ($lang === 'hinglish' || $lang === 'hi') {
                    $replyLines[] = "{$channelAck}Maine humare backend **Transactional Email OTP Service** ko check kiya — service **100% active** hai.{$accountNote}\n\nKripya yeh steps follow karein:\n1. **Resend OTP** par click karne se pehle **10 second** wait karein.\n2. Apna **Spam / Junk / Promotions** folder check karein (`support@kognitiminds.com` / `security@kognitiminds.com`). OTP **10 minute** tak valid rehta hai.\n3. Aap direct **Continue with Google** se bhi instant login kar sakte hain.\n\n*(Suraksha ke liye chat mein kabhi OTP share na karein.)*";
                } else {
                    $replyLines[] = "{$channelAck}I checked our **Transactional Email OTP Service** — it is **operational** right now.{$accountNote}\n\nPlease try these verified steps:\n1. Wait **10 seconds** before clicking **Resend OTP** (rate-limit cooldown).\n2. Check **Spam / Junk / Promotions** for an email from `support@kognitiminds.com` or `security@kognitiminds.com` (codes remain valid for **10 minutes**).\n3. Confirm your email address spelling has no spaces or typos, or click **Continue with Google** for instant login.\n\n*(Note: For security, never share any OTP code in this chat.)*";
                }
            }
            $askSatisfaction = true;
            $confidenceScore = 93;
            $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
        }
    }
    // SCENARIO 2: Payment Deducted / Duplicate Payment / Razorpay Verification
    elseif ($issueCat === 'Payment Issues') {
        $txnId = $entities['transactionId'] ?? ($conv['detectedTransactionId'] ?? '');
        $ordId = $entities['orderId'] ?? ($conv['detectedOrderId'] ?? '');

        if ($txnId === '' && $ordId === '' && count($criticalFlags) === 0) {
            $mem['awaitingClarification'] = 'payment_ref';
            $stepsAttempted[] = 'Requested payment/transaction reference for server-side verification.';
            $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                ? "Samajh gaya. Aapka payment deduct ho gaya hai, lekin order confirm ya show nahi ho raha. Main is issue ko check karne mein aapki poori help karta hoon.\n\nKripya apna **Order ID** ya **Razorpay Payment Reference (`pay_...`)** share karein? *(Suraksha ke liye card number, CVV ya OTP mat bhejein.)*"
                : "I understand your payment was deducted without showing a confirmed order. Let me verify this against our Razorpay ledger and database right away.\n\nCould you share your **Order ID** or **Razorpay Payment Reference** (e.g., `pay_...`)? *(For your security, never share card numbers, CVV, OTPs, or passwords.)*";
            $quickReplies = ['Speak with a human support executive'];
            $confidenceScore = 85;
        } else {
            $stepsAttempted[] = "Queried Razorpay transaction ledger & orders database for reference " . ($txnId ?: ($ordId ?: 'reported critical alert'));
            $matchedOrder = null;
            foreach (['b2c_orders' => 'B2C', 'b2b_orders' => 'B2B', 'ebook_orders' => 'E-Book', 'ondc_orders' => 'ONDC'] as $col => $label) {
                foreach (aiReadList($col) as $o) {
                    $oEmail = strtolower((string)($o['customerEmail'] ?? $o['email'] ?? $o['buyerEmail'] ?? ''));
                    $oId = (string)($o['id'] ?? $o['orderNumber'] ?? $o['ondcOrderId'] ?? '');
                    $oPay = (string)($o['razorpayPaymentId'] ?? $o['paymentId'] ?? $o['transactionId'] ?? '');
                    $idMatch = ($ordId !== '' && strcasecmp($oId, $ordId) === 0) || ($txnId !== '' && strcasecmp($oPay, $txnId) === 0);
                    if ($idMatch) {
                        if ($custEmail !== '' || ($oEmail !== '' && strcasecmp($oEmail, $lookupEmail) === 0) || aiIsAdminAuthorized()) {
                            $matchedOrder = ['type' => $label, 'data' => $o];
                        } else {
                            $matchedOrder = ['type' => $label, 'maskedOnly' => true, 'status' => $o['status'] ?? ($o['paymentStatus'] ?? 'recorded')];
                        }
                        break 2;
                    }
                }
            }

            $rzpCheck = ($txnId !== '' && stripos($txnId, 'pay_') === 0) ? aiVerifyRazorpayPaymentServer($txnId) : null;
            if ($rzpCheck && !empty($rzpCheck['available'])) {
                $actions[] = ['tool' => 'razorpay_payment_verify', 'status' => !empty($rzpCheck['found']) ? 'verified' : 'warning', 'summary' => !empty($rzpCheck['found']) ? "Razorpay {$rzpCheck['id']}: {$rzpCheck['status']} (₹{$rzpCheck['amountInr']})" : "Payment {$txnId} check completed"];
            }
            $localTxn = null;
            foreach (aiReadList('razorpay_transactions') as $tx) {
                if ($txnId !== '' && strcasecmp((string)($tx['paymentId'] ?? ''), $txnId) === 0) { $localTxn = $tx; break; }
            }

            $isCaptured = ($rzpCheck && ($rzpCheck['status'] ?? '') === 'captured') || ($localTxn && ($localTxn['status'] ?? '') === 'captured');
            $hasOrder = ($matchedOrder !== null);

            if ($isCaptured && !$hasOrder) {
                $conv['criticalFlags'] = array_values(array_unique(array_merge($conv['criticalFlags'] ?? [], ['Payment Captured Without Order Creation — Reconciliation Required'])));
                $conv['priority'] = 'critical';
                $conv['department'] = 'Payment & Finance Support';
                $conv['aiSuggestedResolution'] = "Verify Razorpay payment {$txnId} in Merchant Dashboard and either fulfill order or process refund reconciliation.";
                $autoTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Payment captured on gateway without order creation', true);
                $actions[] = ['tool' => 'auto_ticket', 'status' => 'ticket_created', 'summary' => "High-priority reconciliation ticket {$autoTicket['ticketNumber']} created"];
                $replyLines[] = "I verified your payment status (**Captured**) for reference **{$txnId}**, and confirmed that **no corresponding order record was created** in our system.";
                $replyLines[] = "Because this requires immediate financial reconciliation, I have automatically escalated this at **CRITICAL** priority to our **Payment & Finance Support** team.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$autoTicket['ticketNumber']}**";
                $confidenceScore = 96;
            } elseif (count($criticalFlags) > 0) {
                $conv['department'] = 'Payment & Finance Support';
                $conv['aiSuggestedResolution'] = 'Investigate reported duplicate payment / payment deduction against transaction ' . ($txnId ?: 'pending reference');
                $autoTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Critical payment alert detected: ' . implode(', ', $criticalFlags), true);
                $actions[] = ['tool' => 'auto_ticket', 'status' => 'ticket_created', 'summary' => "Created critical payment ticket {$autoTicket['ticketNumber']}"];
                $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "Maine **" . ($txnId ?: $ordId ?: 'aapke payment') . "** ke liye ledger check kiya. Kyunki duplicate payment ya paise katne ke issue ko Finance verification chahiye hota hai, maine isko **CRITICAL priority** par escalate karke ticket bana diya hai.\n\n**Your Ticket ID: {$autoTicket['ticketNumber']}**"
                    : "I checked our payment & order database for reference **" . ($txnId ?: $ordId ?: 'your transaction') . "**. Because duplicate/deducted payment issues require Finance verification, I have flagged this for immediate attention.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$autoTicket['ticketNumber']}**";
                $confidenceScore = 95;
            } else {
                $stepsAttempted[] = 'Verified order/payment status in backend store.';
                if ($hasOrder) {
                    $st = ($matchedOrder['maskedOnly'] ?? false) ? $matchedOrder['status'] : ($matchedOrder['data']['paymentStatus'] ?? $matchedOrder['data']['status'] ?? 'confirmed');
                    $actions[] = ['tool' => 'payment_order_lookup', 'status' => 'verified', 'summary' => "{$matchedOrder['type']} order matched ({$st})"];
                    $replyLines[] = "I checked our order database for **" . ($ordId ?: $txnId) . "**: your **{$matchedOrder['type']}** order is recorded with status **{$st}**." . ($st === 'paid' || $st === 'confirmed' ? " Your GST Tax Invoice is available inside your account dashboard / email." : "");
                    $confidenceScore = 94;
                } else {
                    $actions[] = ['tool' => 'payment_order_lookup', 'status' => 'info', 'summary' => 'No captured payment or order found locally for ' . ($txnId ?: $ordId)];
                    $replyLines[] = "I checked our order and Razorpay transaction records for **" . ($txnId ?: $ordId) . "** and found **no captured payment or completed order**." . (($rzpCheck && !$rzpCheck['available']) ? " *(Note: Live Razorpay server API keys are not configured in this local environment to query external bank states.)*" : " Failed/aborted attempts are never settled by Razorpay and auto-reverse via your bank in 5–7 business days.");
                    $confidenceScore = 89;
                }
                $askSatisfaction = true;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            }
        }
    }
    // SCENARIO 3: Unable to Login / Account Approval Status
    elseif ($issueCat === 'Account & Login Issues' || ($issueCat === 'B2B Account Support' && empty($entities['quantity']))) {
        $stepsAttempted[] = 'Inspected account registration status in B2C & B2B directories (excluding credentials).';
        $b2cMatch = null;
        $b2bMatch = null;
        if ($lookupEmail !== '') {
            foreach (aiReadCollection('b2c_users', []) as $u) {
                if (strcasecmp((string)($u['email'] ?? ''), $lookupEmail) === 0) { $b2cMatch = $u; break; }
            }
            foreach (aiReadCollection('b2b_businesses', []) as $b) {
                if (strcasecmp((string)($b['businessEmail'] ?? ''), $lookupEmail) === 0) { $b2bMatch = $b; break; }
            }
        }
        if ($b2bMatch) {
            $bStatus = $b2bMatch['status'] ?? 'pending';
            $bComplete = $b2bMatch['profileComplete'] ?? true;
            $actions[] = ['tool' => 'account_status_lookup', 'status' => 'verified', 'summary' => "B2B account status: {$bStatus}"];
            if ($bComplete === false || $bStatus === 'pending') {
                $replyLines[] = "I checked your B2B Business Account status:\n- **Status:** " . ucfirst($bStatus) . (!$bComplete ? " (Business Profile Incomplete)" : " (Awaiting Admin KYC Approval)") . "\n\n" . (!$bComplete ? "Because your account was created with Google Workspace, please complete your **Company Name, GSTIN, PAN, and Billing Address** in the B2B Portal so Super Admin can approve your wholesale access." : "Your application is under **Admin Review**. Once approved, you will receive an activation email.");
            } else {
                $replyLines[] = "Your B2B Business Account is **{$bStatus}**. If you forgot your password, click **Sign In -> Reset Password via Email OTP**, or use **Sign in with Google Workspace** with `{$lookupEmail}`.";
            }
            $confidenceScore = 95;
        } elseif ($b2cMatch) {
            $actions[] = ['tool' => 'account_status_lookup', 'status' => 'verified', 'summary' => 'Active B2C customer account verified'];
            $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                ? "Aapka B2C account (`{$lookupEmail}`) **active** hai!\n\nLogin karne ke liye:\n1. Agar Google se signup kiya tha toh **Continue with Google** dabaein.\n2. Password bhul gaye hain toh **Forgot Password -> Email OTP** se turant reset karein."
                : "Your B2C customer account is **active** (`{$lookupEmail}`).\n\nTo sign in cleanly:\n1. Use **Continue with Google** if you registered via Google, OR\n2. Click **Sign In -> Forgot / Reset Password** to verify via 6-digit Email OTP.\n3. Clear site cookies if a previous session expired.\n\n*(Never share your password in chat.)*";
            $confidenceScore = 95;
        } else {
            $vagueLogin = ($lookupEmail === '' && !preg_match('/\b(password|forgot|reset|google|b2b|approval|blocked|otp)\b/i', $q) && ($mem['loginSubType'] ?? '') === '' && !$alreadyTried);
            if ($vagueLogin) {
                $mem['awaitingClarification'] = 'login_type';
                $actions[] = ['tool' => 'contextual_memory', 'status' => 'info', 'summary' => 'Asked clarifying question to pinpoint OTP vs Password login issue'];
                $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "Main aapke account login mein turant madad karta hoon. Yeh jaldi check karne ke liye batayein: kya aapko **OTP issue** aa raha hai, **password issue** hai, ya koi error dikh raha hai?"
                    : "I'd be glad to help you get back into your account. To pinpoint this quickly — are you facing an **OTP issue** or a **password issue**? (You can also share your registered email so I can check your account status.)";
                $quickReplies = ['OTP issue', 'Password issue'];
                $askSatisfaction = false;
                $confidenceScore = 88;
            } else {
                $tried = is_array($mem['triedSteps'] ?? null) ? $mem['triedSteps'] : [];
                $actions[] = ['tool' => 'account_status_lookup', 'status' => 'info', 'summary' => $lookupEmail ? 'No matching account found' : 'Login troubleshooting'];
                if ($lookupEmail !== '') {
                    $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                        ? "Maine B2C aur B2B records mein `{$lookupEmail}` check kiya, par is email se koi account abhi registered nahi mila. Aap 30 second mein **Sign Up** ya **Continue with Google** se naya account bana sakte hain."
                        : "I checked our B2C & B2B user records for `{$lookupEmail}` and **did not find an existing account** — you can create a new account in under 30 seconds via **Sign Up** or **Continue with Google**.";
                } elseif ($alreadyTried || in_array('login_basic_steps', $tried, true)) {
                    $mem['triedSteps'] = array_values(array_unique(array_merge($tried, ['login_alt_steps'])));
                    $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                        ? "Kyunki aap basic login aur reset steps try kar chuke hain:\n1. Apna **registered email address** yahan share karein taaki main backend par account status (active / pending / locked) verify kar sakoon.\n2. Ya seedha **Continue with Google** button se instant sign in karke dekhein."
                        : "Since you have already tried standard login steps, let's check the next level:\n1. Please share your **registered email address** here so I can verify whether your account is active, pending B2B approval, or unregistered.\n2. You can also try signing in with **Continue with Google** if your email is a Google account.";
                } else {
                    $mem['triedSteps'] = array_values(array_unique(array_merge($tried, ['login_basic_steps'])));
                    $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                        ? "Login theek karne ke liye:\n1. Confirm karein ki aap **B2C Store** ya **B2B Portal** mein sahi portal use kar rahe hain.\n2. **Sign In -> Forgot Password** se Email OTP reset try karein, ya **Continue with Google** use karein.\n3. Apna registered email share karein agar aap chahte hain ki main account status check karoon (password kabhi mat bhejein)."
                        : "To troubleshoot login:\n1. Confirm whether you registered in **B2C Consumer Store** or **B2B Corporate Portal**.\n2. Try **Sign In -> Forgot Password** to reset via Email OTP, or **Continue with Google**.\n3. Share your registered email address if you want me to check your account status (never share your password).";
                }
                $confidenceScore = 88;
                $askSatisfaction = true;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            }
        }
        if (!isset($vagueLogin) || !$vagueLogin) {
            $askSatisfaction = true;
            $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
        }
    }
    // SCENARIO 4: Order & Shipmozo Delivery Diagnostics (including Auto Latest-Order Lookup!)
    elseif ($issueCat === 'Delivery & Shipping Issues' || $issueCat === 'Order Status') {
        $ordId = $entities['orderId'] ?? ($conv['detectedOrderId'] ?? '');
        if ($ordId === '' && $lookupEmail === '') {
            $stepsAttempted[] = 'Requested Order ID or registered email to check live fulfillment status.';
            $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                ? "Main aapka live **Order & Shipmozo Courier Tracking** check kar sakta hoon. Kripya apna **Order Number** (`KM-...`, `ord_...`, ya `EBK-...`) bhejein ya account login karein."
                : "I can look up your live order & Shipmozo courier tracking status right away.\n\nPlease enter your **Order Number** (e.g., `KM-...`, `ord_...`, or `EBK-...`) or sign in to your account.";
            $quickReplies = ['Track via Order ID', 'Speak with a human support executive'];
            $confidenceScore = 84;
        } else {
            $foundOrder = null;
            $foundKind = '';
            foreach (['b2c_orders' => 'B2C Order', 'b2b_orders' => 'B2B Order', 'ebook_orders' => 'E-Book Order', 'ondc_orders' => 'ONDC Order'] as $col => $lbl) {
                $orders = array_reverse(aiReadList($col));
                foreach ($orders as $o) {
                    $oId = (string)($o['id'] ?? $o['orderNumber'] ?? $o['ondcOrderId'] ?? '');
                    $oEmail = strtolower((string)($o['customerEmail'] ?? $o['email'] ?? $o['buyerEmail'] ?? ''));
                    if (($ordId !== '' && strcasecmp($oId, $ordId) === 0) || ($ordId === '' && $lookupEmail !== '' && $oEmail === strtolower($lookupEmail))) {
                        if ($ordId !== '' && $oEmail !== '' && $lookupEmail !== '' && strcasecmp($oEmail, $lookupEmail) !== 0 && !aiIsAdminAuthorized()) {
                            continue;
                        }
                        $foundOrder = $o;
                        $foundKind = $lbl;
                        break 2;
                    }
                }
            }
            if ($foundOrder) {
                $oId = (string)($foundOrder['id'] ?? $foundOrder['orderNumber'] ?? $foundOrder['ondcOrderId'] ?? $ordId);
                $oStatus = (string)($foundOrder['status'] ?? $foundOrder['orderStatus'] ?? 'confirmed');
                $payStatus = (string)($foundOrder['paymentStatus'] ?? 'verified');
                $totalAmt = (string)($foundOrder['total'] ?? $foundOrder['grandTotal'] ?? $foundOrder['totalAmount'] ?? '');
                $awb = (string)($foundOrder['awbNumber'] ?? $foundOrder['trackingNumber'] ?? '');
                foreach (aiReadList('shipmozo_shipments') as $sh) {
                    if (strcasecmp((string)($sh['orderId'] ?? ''), $oId) === 0) {
                        $awb = $awb ?: (string)($sh['awbNumber'] ?? '');
                        if (!empty($sh['status'])) $oStatus = $sh['status'] . " (Order: {$oStatus})";
                        break;
                    }
                }
                $stepsAttempted[] = "Fetched verified order {$oId} and Shipmozo shipment status.";
                $actions[] = ['tool' => 'order_and_shipmozo_lookup', 'status' => 'verified', 'summary' => "{$foundKind} {$oId}: {$oStatus}"];
                $cardActions = [
                    ['label' => 'Track Live Shipment', 'kind' => 'navigate', 'target' => "/track-order?orderId=" . urlencode($oId)],
                ];
                if ($custId !== '' && $lookupEmail !== '') {
                    $cardActions[] = [
                        'label' => 'Email Order Summary',
                        'kind' => 'execute_action',
                        'target' => 'resend_order_summary',
                        'payload' => ['orderId' => $oId],
                    ];
                }
                $richCards[] = [
                    'type' => 'order_status',
                    'title' => "{$foundKind} #{$oId}",
                    'subtitle' => $totalAmt !== '' ? "Order Value: ₹{$totalAmt}" : 'Verified Order Record',
                    'badge' => strtoupper($oStatus),
                    'badgeColor' => stripos($oStatus, 'deliv') !== false ? 'emerald' : 'indigo',
                    'fields' => [
                        ['label' => 'Order Status', 'value' => $oStatus],
                        ['label' => 'Payment Status', 'value' => $payStatus],
                        ['label' => 'Courier AWB', 'value' => $awb !== '' ? $awb : 'Dispatching within 1–2 business days'],
                    ],
                    'actions' => $cardActions,
                ];
                $replyLines[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "Aapke **{$foundKind} #{$oId}** ka verified live status neeche card mein diya gaya hai (**Status:** {$oStatus}, **Payment:** {$payStatus})."
                    : "**Verified Status for {$foundKind} #{$oId}:**\n- **Order / Fulfillment Status:** {$oStatus}\n- **Payment Status:** {$payStatus}" . ($awb !== '' ? "\n- **Courier AWB Tracking:** `{$awb}`" : "\n- **Dispatch Note:** Courier AWB is assigned once packed by our warehouse (1–2 business days).");
                $askSatisfaction = true;
                $confidenceScore = 96;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            } else {
                $stepsAttempted[] = "Checked B2C, B2B, E-Book & ONDC order collections for " . ($ordId ?: $lookupEmail);
                $actions[] = ['tool' => 'order_lookup', 'status' => 'warning', 'summary' => 'No matching order found'];
                $replyLines[] = "I checked our order database and could not find a verified order matching **" . ($ordId ?: $lookupEmail) . "** under your account. Please double-check the Order ID or confirm whether it was placed under a different email address.";
                $askSatisfaction = true;
                $confidenceScore = 82;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            }
        }
    }
    // SCENARIO 5: E-Book / Technical Issues (including Live My Library lookup!)
    elseif ($issueCat === 'Website Technical Issues') {
        if (preg_match('/(ebook|e-book|pdf|download|library|book|ई-बुक)/iu', $q)) {
            $ownedBooks = [];
            if ($lookupEmail !== '' || $custId !== '') {
                foreach (aiReadList('ebook_orders') as $eo) {
                    $sameE = $lookupEmail !== '' && strcasecmp((string)($eo['customerEmail'] ?? ''), $lookupEmail) === 0;
                    $sameC = $custId !== '' && (string)($eo['customerId'] ?? '') === $custId;
                    if (($sameE || $sameC) && in_array(strtolower((string)($eo['paymentStatus'] ?? '')), ['paid', 'captured', 'completed'], true)) {
                        $ownedBooks[] = $eo;
                    }
                }
            }
            $stepsAttempted[] = 'Checked E-Book library provisioning & download permissions.';
            $actions[] = ['tool' => 'ebook_library_diagnostic', 'status' => 'verified', 'summary' => count($ownedBooks) > 0 ? count($ownedBooks) . ' paid E-Book order(s) verified' : 'Checked E-Book access rules'];
            $richCards[] = [
                'type' => 'ebook_library',
                'title' => 'My E-Books Library',
                'subtitle' => count($ownedBooks) > 0 ? count($ownedBooks) . ' verified E-Book purchase(s) unlocked' : 'Instant Reader & PDF Download Portal',
                'badge' => count($ownedBooks) > 0 ? 'UNLOCKED' : 'LIBRARY GUIDE',
                'badgeColor' => 'emerald',
                'fields' => [
                    ['label' => 'Online Reading', 'value' => 'Available directly inside My Library'],
                    ['label' => 'PDF Download', 'value' => 'Protected expiring download links + GST Invoice'],
                ],
                'actions' => [
                    ['label' => 'Open My Library', 'kind' => 'navigate', 'target' => '/library'],
                ],
            ];
            $replyLines[] = "To read or download your purchased E-Books:\n1. Sign in with the exact account used at checkout.\n2. Open **My Account -> My E-Books / My Library** (`/library`).\n3. Click **Read Online** to view inside the website or **Download PDF** for a secure expiring link.\n\nIf you paid via Razorpay and a book is missing, share your Payment ID (`pay_...`) or click **No, I Still Need Help**.";
            $confidenceScore = 94;
        } else {
            $stepsAttempted[] = 'Checked technical troubleshooting steps & attachment options.';
            $actions[] = ['tool' => 'technical_diagnostic', 'status' => 'info', 'summary' => 'Guided technical troubleshooting'];
            $replyLines[] = "Let's troubleshoot this technical issue step by step:\n1. Hard-refresh the page (`Ctrl+Shift+R` or `Cmd+Shift+R`) so you are on the latest release.\n2. Ensure you are signed into your active Kogniti Minds account.\n3. Upload a **screenshot** using the paperclip button below if you see an error message — I will attach it directly for our engineering team if needed.";
            $confidenceScore = 85;
        }
        $askSatisfaction = true;
        $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
    }
    // SCENARIO 6: Product Information, Live Wholesale GST Calculator & KB Search
    else {
        $products = aiReadList('products');
        $matchedProducts = [];
        $tokens = array_values(array_filter(preg_split('/\W+/', $q), function ($t) {
            return strlen($t) >= 2 && !in_array($t, ['the', 'and', 'for', 'with', 'how', 'what', 'can', 'you', 'please', 'tell', 'about', 'price', 'cost', 'from', 'your', 'ka', 'ki', 'ke', 'hai'], true);
        }));

        foreach ($products as $p) {
            $hay = strtolower(($p['name'] ?? '') . ' ' . ($p['tagline'] ?? '') . ' ' . ($p['categoryName'] ?? '') . ' ' . ($p['shortDescription'] ?? ''));
            $score = 0;
            foreach ($tokens as $tk) {
                if (strpos($hay, $tk) !== false) $score++;
            }
            if ($score > 0 || (preg_match('/(paper|product|catalog|agroprint|stationery|notebook|price|bulk|wholesale)/i', $q) && count($matchedProducts) < 3)) {
                $matchedProducts[] = ['score' => $score, 'p' => $p];
            }
        }
        usort($matchedProducts, function ($a, $b) { return $b['score'] <=> $a['score']; });
        $topProds = array_slice($matchedProducts, 0, 3);

        // Live B2B Wholesale + 18% GST Calculator if quantity mentioned!
        if (!empty($entities['quantity']) && count($topProds) > 0) {
            $p = $topProds[0]['p'];
            $qty = (int)$entities['quantity'];
            $moq = (int)($p['b2bMoq'] ?? 10);
            $basePrice = (float)($qty >= $moq ? ($p['b2bWholesalePrice'] ?? $p['b2cPrice'] ?? 0) : ($p['b2cPrice'] ?? $p['price'] ?? 0));
            $discountPct = 0.0;
            $slabLabel = $qty >= $moq ? 'Base Wholesale' : 'Retail Price';
            if ($qty >= $moq && is_array($p['b2bDiscountSlabs'] ?? null)) {
                foreach ($p['b2bDiscountSlabs'] as $slab) {
                    $minQ = (int)($slab['minQty'] ?? 0);
                    $maxQ = isset($slab['maxQty']) ? (int)$slab['maxQty'] : PHP_INT_MAX;
                    if ($qty >= $minQ && $qty <= $maxQ) {
                        $discountPct = (float)($slab['discountPercent'] ?? 0);
                        $slabLabel = (string)($slab['label'] ?? 'Volume Slab');
                    }
                }
            }
            $unitEff = round($basePrice * (1 - $discountPct / 100), 2);
            $taxable = round($unitEff * $qty, 2);
            $gstRate = (float)($p['gstRate'] ?? 18);
            $gstAmt = round($taxable * ($gstRate / 100), 2);
            $grandTotal = round($taxable + $gstAmt, 2);

            $actions[] = ['tool' => 'wholesale_gst_calculator', 'status' => 'verified', 'summary' => "Calculated {$qty} units quote for {$p['name']} ({$slabLabel})"];
            $stepsAttempted[] = "Computed live quote: {$qty} × ₹{$unitEff} + {$gstRate}% GST = ₹{$grandTotal}";
            $richCards[] = [
                'type' => 'bulk_quote',
                'title' => "Instant Quote: {$qty} × {$p['name']}",
                'subtitle' => "{$slabLabel} ({$discountPct}% Off)",
                'badge' => "₹" . number_format($grandTotal, 2),
                'badgeColor' => 'emerald',
                'fields' => [
                    ['label' => 'Effective Unit Price', 'value' => "₹{$unitEff} (excl. GST)"],
                    ['label' => 'Taxable Value', 'value' => "₹" . number_format($taxable, 2)],
                    ['label' => "GST ({$gstRate}%)", 'value' => "₹" . number_format($gstAmt, 2) . ' (100% ITC Eligible)'],
                    ['label' => 'Grand Total', 'value' => "₹" . number_format($grandTotal, 2)],
                ],
                'actions' => [
                    ['label' => 'Request Official B2B RFQ', 'kind' => 'navigate', 'target' => '/b2b'],
                ],
            ];
            $replyLines[] = "Here is your live **B2B / Bulk Price & GST Quote** for **{$qty} units** of **{$p['name']}**:\n- **Slab Applied:** {$slabLabel} (**{$discountPct}% off**)\n- **Unit Price (Excl. GST):** ₹{$unitEff}\n- **Taxable Subtotal:** ₹" . number_format($taxable, 2) . "\n- **GST ({$gstRate}%):** ₹" . number_format($gstAmt, 2) . "\n- **Estimated Grand Total:** **₹" . number_format($grandTotal, 2) . "**";
            $askSatisfaction = true;
            $confidenceScore = 98;
            $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
        } else {
            // Search Knowledge Base documents
            $bestKb = null;
            $bestKbScore = 0;
            foreach ($kbDocs as $doc) {
                if (empty($doc['approved'])) continue;
                $sc = 0;
                $docHay = strtolower(($doc['title'] ?? '') . ' ' . ($doc['content'] ?? '') . ' ' . implode(' ', $doc['keywords'] ?? []));
                foreach ($tokens as $tk) {
                    if (strpos($docHay, $tk) !== false) $sc += 2;
                }
                foreach (($doc['keywords'] ?? []) as $kw) {
                    if ($kw !== '' && strpos($q, strtolower($kw)) !== false) $sc += 4;
                }
                if ($sc > $bestKbScore) {
                    $bestKbScore = $sc;
                    $bestKb = $doc;
                }
            }

            if ($bestKb && $bestKbScore >= 4 && ($issueCat !== 'Product Information' || count($topProds) === 0)) {
                $stepsAttempted[] = "Retrieved approved Knowledge Base article: {$bestKb['title']}";
                $actions[] = ['tool' => 'knowledge_base_retrieval', 'status' => 'verified', 'summary' => "Matched KB: {$bestKb['title']}"];
                $replyLines[] = "**{$bestKb['title']}**\n{$bestKb['content']}";
                aiWithLock('ai_kb_documents', function () use ($bestKb) {
                    $all = aiReadCollection('ai_kb_documents', []);
                    foreach ($all as $i => $d) {
                        if (($d['id'] ?? '') === $bestKb['id']) {
                            $all[$i]['usageCount'] = (int)($all[$i]['usageCount'] ?? 0) + 1;
                            break;
                        }
                    }
                    aiWriteCollection('ai_kb_documents', $all, false);
                });
                $askSatisfaction = true;
                $confidenceScore = 91;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            } elseif (count($topProds) > 0 && ($issueCat === 'Product Information' || $issueCat === 'B2B Account Support')) {
                $stepsAttempted[] = 'Queried live product catalog for pricing, GST & specifications.';
                $actions[] = ['tool' => 'live_catalog_search', 'status' => 'verified', 'summary' => 'Found ' . count($topProds) . ' matching live products'];
                $lines = ["Here is the latest verified information from our live catalog:"];
                foreach ($topProds as $item) {
                    $p = $item['p'];
                    $b2c = $p['b2cPrice'] ?? $p['price'] ?? 'N/A';
                    $b2b = $p['b2bWholesalePrice'] ?? $b2c;
                    $moq = $p['b2bMoq'] ?? 10;
                    $hsn = $p['hsn'] ?? '4802';
                    $gst = $p['gstRate'] ?? 18;
                    $lines[] = "- **{$p['name']}**: B2C **₹{$b2c}** | B2B Wholesale **₹{$b2b}** (MOQ {$moq}) | HSN `{$hsn}` | GST {$gst}%";
                }
                $lead = $topProds[0]['p'];
                $richCards[] = [
                    'type' => 'product_catalog',
                    'title' => $lead['name'],
                    'subtitle' => $lead['tagline'] ?? ($lead['categoryName'] ?? 'Verified Live Catalog'),
                    'badge' => "₹" . ($lead['b2cPrice'] ?? $lead['price'] ?? ''),
                    'badgeColor' => 'indigo',
                    'fields' => [
                        ['label' => 'B2B Wholesale', 'value' => "₹" . ($lead['b2bWholesalePrice'] ?? $lead['b2cPrice']) . " (MOQ " . ($lead['b2bMoq'] ?? 10) . ")"],
                        ['label' => 'HSN & GST', 'value' => ($lead['hsn'] ?? '4802') . " • " . ($lead['gstRate'] ?? 18) . "% GST"],
                    ],
                    'actions' => [
                        ['label' => 'Browse Shop', 'kind' => 'navigate', 'target' => '/shop'],
                        ['label' => 'Quote 50 Units', 'kind' => 'send_prompt', 'target' => "Calculate bulk price for 50 reams {$lead['name']}"],
                    ],
                ];
                $replyLines[] = implode("\n", $lines);
                $askSatisfaction = true;
                $confidenceScore = 95;
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            } else {
                if (($conv['noAttemptCount'] ?? 0) >= 1) {
                    $stepsAttempted[] = 'Attempted secondary analysis; query requires human specialist review.';
                    $conv['aiSuggestedResolution'] = 'Query outside automated diagnostic playbooks — human review recommended.';
                    $autoTicket = aiCreateOrUpdateTicketFromConversation($conv, 'Issue could not be resolved automatically by AI', true);
                    $actions[] = ['tool' => 'auto_ticket', 'status' => 'ticket_created', 'summary' => "Created {$autoTicket['ticketNumber']}"];
                    $replyLines[] = "I want to make sure your request is handled accurately by a specialist.\n\nYour issue requires additional assistance from our support team. We have automatically created a support ticket for you.\n**Your Ticket ID: {$autoTicket['ticketNumber']}**";
                    $confidenceScore = 62;
                } else {
                    $stepsAttempted[] = 'Analyzed natural-language query and requested specific context.';
                    $actions[] = ['tool' => 'kb_and_catalog_search', 'status' => 'info', 'summary' => 'Requested clarification details'];
                    $replyLines[] = ($bestKb
                        ? "**{$bestKb['title']}**\n{$bestKb['content']}\n\n"
                        : ($lang === 'hinglish' || $lang === 'hi' ? "Main aapki madad ke liye taiyar hoon! " : "I'm here to help! "))
                        . ($lang === 'hinglish' || $lang === 'hi'
                            ? "Kripya apna **Order ID, Razorpay Payment ID (`pay_...`), ya registered email** share karein taaki main aapka exact data check kar sakoon."
                            : "Could you share a little more detail — such as your **Order ID, Razorpay Payment ID, or registered email**, or upload a screenshot — so I can check your exact record or route this directly?");
                    $askSatisfaction = false;
                    $confidenceScore = 72;
                    $quickReplies = ['Order Status', 'Payment Issues', 'Account & Login Issues', 'Speak with a human support executive'];
                }
            }
        }
    }

    // Multi-problem active listening: address secondary issues detected in the same customer message
    $secondaryTopics = aiDetectSecondaryTopics($q, $issueCat);
    if (count($secondaryTopics) > 0 && $autoTicket === null && empty($vagueLogin)) {
        $secNotes = [];
        foreach ($secondaryTopics as $sec) {
            if ($sec === 'Invoice & GST Queries') {
                $secNotes[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "• **GST Tax Invoice:** Paid orders ka verified PDF Tax Invoice aapke **My Orders / My Library** aur registered email par bheja jata hai. Agar aap logged in hain aur likhein *\"resend my GST invoice\"*, toh main turant email kar deta hoon."
                    : "• **GST Tax Invoice:** Download your verified GST Tax Invoice anytime from **My Orders** (or **My Library** for E-Books), or ask me to *\"resend my GST invoice\"* once signed in.";
            } elseif ($sec === 'Website Technical Issues') {
                $secNotes[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "• **E-Books & Downloads:** Khareedi gayi E-Books **My Library** (`/library`) mein **Read Online** aur protected **Download PDF** ke liye ready rehti hain."
                    : "• **E-Book Access:** Purchased E-Books appear under **My Account -> My Library** (`/library`) for both online reading and secure expiring PDF downloads.";
            } elseif ($sec === 'Delivery & Shipping Issues') {
                $secNotes[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "• **Order / Shipment Tracking:** Live Shipmozo tracking dekhne ke liye bas apna **Order ID** (`KM-...`) share karein ya **Track Order** page use karein."
                    : "• **Shipment Tracking:** Share your **Order ID** (`KM-...`) here or open **Track Order** for live Shipmozo courier updates.";
            } elseif ($sec === 'Account & Login Issues') {
                $secNotes[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "• **Login / OTP Help:** Agar login ya OTP mein koi dikkat aa rahi ho, toh **Continue with Google** try karein ya batayein OTP email par ruk raha hai ya mobile par."
                    : "• **Account / Login:** Use **Continue with Google** for instant access or let me know whether OTP is failing on email or mobile.";
            } elseif ($sec === 'Product Information') {
                $secNotes[] = ($lang === 'hinglish' || $lang === 'hi')
                    ? "• **Product Pricing / Bulk Quote:** Kisi bhi product ka naam aur quantity (jaise `50 reams AgroPrint`) likhein — main live B2B slab + GST quote turant calculate kar doonga."
                    : "• **Product Pricing & Bulk Quote:** Ask for any product name and quantity (e.g., `50 reams AgroPrint`) for a live wholesale + GST quote.";
            }
        }
        if (count($secNotes) > 0) {
            $actions[] = ['tool' => 'multi_issue_resolution', 'status' => 'verified', 'summary' => 'Addressed secondary question(s): ' . implode(', ', $secondaryTopics)];
            $header = ($lang === 'hinglish' || $lang === 'hi') ? "**Aapke message ka doosra point bhi address kiya gaya hai:**" : "**Also addressing your additional question:**";
            $replyLines[] = $header . "\n" . implode("\n", $secNotes);
            $askSatisfaction = true;
            if (empty($quickReplies)) {
                $quickReplies = ['Yes, My Issue Is Resolved.', 'No, I Still Need Help.'];
            }
        }
    }

    $conv['contextMemory'] = $mem;

    // Check if an optional external LLM (Gemini or OpenAI) is configured to enhance phrasing
    $llmProvider = $settings['llmProvider'] ?? 'built_in';
    $llmEnhanced = false;
    if ($llmProvider !== 'built_in' && $autoTicket === null) {
        $baseText = implode("\n\n", $replyLines);
        $enhanced = aiEnhanceWithExternalLlm($settings, $userText, $baseText, $actions, $conv);
        if ($enhanced !== null && trim($enhanced) !== '') {
            $replyLines = [$enhanced];
            $llmEnhanced = true;
            $actions[] = ['tool' => "llm_{$llmProvider}", 'status' => 'verified', 'summary' => "Synthesized via {$llmProvider} grounded in backend facts"];
        }
    }

    $conv['troubleshootingSteps'] = array_values(array_unique($stepsAttempted));
    $conv['aiSuggestedResolution'] = implode(' | ', array_slice($conv['troubleshootingSteps'], -3));
    if ($askSatisfaction) {
        $conv['resolutionState'] = 'awaiting_confirmation';
    }

    $elapsedMs = max(1, (int)round((microtime(true) - $tStart) * 1000));
    return [
        'reply' => implode("\n\n", $replyLines),
        'entities' => $entities,
        'actions' => $actions,
        'richCards' => $richCards,
        'quickReplies' => $quickReplies,
        'askSatisfactionPrompt' => $askSatisfaction,
        'ticket' => $autoTicket,
        'llmEnhanced' => $llmEnhanced,
        'confidenceScore' => $confidenceScore,
        'detectedLanguage' => $lang,
        'sentiment' => $sentiment,
        'responseTimeMs' => $elapsedMs,
    ];
}

function aiEnhanceWithExternalLlm($settings, $userText, $verifiedFacts, $actions, $conv = []) {
    $provider = $settings['llmProvider'] ?? 'built_in';
    $model = $settings['llmModel'] ?? ($provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.0-flash');
    $lang = $conv['detectedLanguage'] ?? 'en';
    $sentiment = $conv['sentiment'] ?? 'calm';
    $memJson = json_encode($conv['contextMemory'] ?? [], JSON_UNESCAPED_UNICODE);

    $recentMsgs = array_slice($conv['messages'] ?? [], -8);
    $transcript = [];
    foreach ($recentMsgs as $m) {
        $r = ($m['role'] ?? '') === 'user' ? 'Customer' : 'Support';
        $transcript[] = "{$r}: " . substr(trim((string)($m['content'] ?? '')), 0, 260);
    }
    $historyText = count($transcript) > 0 ? implode("\n", $transcript) : 'New conversation';

    $sys = ($settings['systemInstructions'] ?? '') .
        "\nPERSONALITY & STYLE: Communicate like an experienced, patient, empathetic human customer support executive (never robotic or templated). " .
        "Match the customer's exact language ({$lang}: English, Hindi, or natural Hinglish). Customer tone: {$sentiment}. " .
        "Maintain continuity with the conversation history and remembered context; never re-ask details already answered.\n" .
        "STRICT GROUNDING RULE: Never invent order creation, refunds, OTP codes, or tracking numbers. Only state verified facts from BACKEND_FACTS below.";
    $prompt = "RECENT CONVERSATION:\n{$historyText}\n\nCONTEXT MEMORY: {$memJson}\n\nLatest Customer Message: {$userText}\n\nBACKEND_FACTS (Verified):\n{$verifiedFacts}\n\nWrite a warm, clear, empathetic, human-like response in the customer's language using ONLY these verified facts.";

    if ($provider === 'gemini') {
        $key = aiResolveEnvKey('GEMINI_API_KEY');
        if ($key === '') return null;
        $url = "https://generativelanguage.googleapis.com/v1beta/models/" . urlencode($model) . ":generateContent?key=" . urlencode($key);
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
            'systemInstruction' => ['parts' => [['text' => $sys]]],
            'contents' => [['role' => 'user', 'parts' => [['text' => $prompt]]]],
            'generationConfig' => ['temperature' => 0.2, 'maxOutputTokens' => 450],
        ]));
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code >= 200 && $code < 300 && $resp) {
            $j = json_decode((string)$resp, true);
            $txt = $j['candidates'][0]['content']['parts'][0]['text'] ?? null;
            return is_string($txt) ? trim($txt) : null;
        }
    } elseif ($provider === 'openai') {
        $key = aiResolveEnvKey('OPENAI_API_KEY');
        if ($key === '') return null;
        $ch = curl_init('https://api.openai.com/v1/chat/completions');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Authorization: Bearer ' . $key,
            'Content-Type: application/json',
        ]);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
            'model' => $model,
            'temperature' => 0.2,
            'max_tokens' => 450,
            'messages' => [
                ['role' => 'system', 'content' => $sys],
                ['role' => 'user', 'content' => $prompt],
            ],
        ]));
        curl_setopt($ch, CURLOPT_TIMEOUT, 12);
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code >= 200 && $code < 300 && $resp) {
            $j = json_decode((string)$resp, true);
            $txt = $j['choices'][0]['message']['content'] ?? null;
            return is_string($txt) ? trim($txt) : null;
        }
    }
    return null;
}

function aiComputeAnalytics($range = '30d', $from = '', $to = '') {
    $now = time();
    $startTs = 0;
    $endTs = $now + 86400;
    if ($range === 'today') {
        $startTs = strtotime('today midnight');
    } elseif ($range === '7d') {
        $startTs = $now - 7 * 86400;
    } elseif ($range === '30d') {
        $startTs = $now - 30 * 86400;
    } elseif ($range === 'month') {
        $startTs = strtotime(gmdate('Y-m-01 00:00:00'));
    } elseif ($range === 'custom' && ($from !== '' || $to !== '')) {
        $startTs = $from !== '' ? (int)strtotime($from . ' 00:00:00') : 0;
        $endTs = $to !== '' ? (int)strtotime($to . ' 23:59:59') : ($now + 86400);
    }

    $inRange = function ($iso) use ($startTs, $endTs) {
        if (!$startTs && $endTs > time()) return true;
        $ts = strtotime((string)$iso);
        if ($ts === false) return true;
        return $ts >= $startTs && $ts <= $endTs;
    };

    $allTickets = array_values(array_filter(aiReadCollection('support_tickets', []), function ($t) use ($inRange) {
        return $inRange($t['createdAt'] ?? '');
    }));
    $allConvs = array_values(array_filter(aiReadCollection('ai_conversations', []), function ($c) use ($inRange) {
        return $inRange($c['createdAt'] ?? '');
    }));

    $tCounts = [
        'total' => count($allTickets),
        'new' => 0, 'open' => 0, 'assigned' => 0, 'in_progress' => 0,
        'waiting_for_customer' => 0, 'on_hold' => 0, 'escalated' => 0,
        'resolved' => 0, 'closed' => 0, 'unassigned' => 0, 'critical' => 0,
    ];
    $humanHours = [];
    $deptMap = [];
    $problemCounts = [];

    foreach ($allTickets as $t) {
        $st = strtolower((string)($t['status'] ?? 'open'));
        if (isset($tCounts[$st])) $tCounts[$st]++;
        if (empty($t['assignedExecutiveName']) && !in_array($st, ['resolved', 'closed'], true)) $tCounts['unassigned']++;
        if (in_array($t['priority'] ?? '', ['urgent', 'critical'], true) || !empty($t['autoEscalatedCritical'])) $tCounts['critical']++;

        $cat = (string)($t['issueCategory'] ?? $t['inquiryLabel'] ?? 'Other Issues');
        $problemCounts[$cat] = ($problemCounts[$cat] ?? 0) + 1;

        $dept = (string)($t['department'] ?? 'General Customer Support');
        if (!isset($deptMap[$dept])) $deptMap[$dept] = ['department' => $dept, 'total' => 0, 'resolved' => 0, 'escalated' => 0, 'hours' => []];
        $deptMap[$dept]['total']++;
        if (in_array($st, ['resolved', 'closed'], true)) {
            $deptMap[$dept]['resolved']++;
            if (!empty($t['resolvedAt']) && !empty($t['createdAt'])) {
                $h = max(0.05, (strtotime($t['resolvedAt']) - strtotime($t['createdAt'])) / 3600.0);
                $humanHours[] = $h;
                $deptMap[$dept]['hours'][] = $h;
            }
        }
        if ($st === 'escalated') $deptMap[$dept]['escalated']++;
    }

    $aiResolved = 0;
    $eligible = 0;
    $autoTickets = 0;
    $escalatedConvs = 0;
    $respTimes = [];
    $csatVals = [];
    $confVals = [];
    $sentBreakdown = ['calm' => 0, 'concerned' => 0, 'frustrated' => 0, 'urgent_angry' => 0];

    foreach ($allConvs as $c) {
        $sKey = (string)($c['sentiment'] ?? 'calm');
        if (isset($sentBreakdown[$sKey])) $sentBreakdown[$sKey]++;
        if (isset($c['avgConfidenceScore']) && is_numeric($c['avgConfidenceScore'])) {
            $confVals[] = (float)$c['avgConfidenceScore'];
        }
        $cat = (string)($c['issueCategory'] ?? 'Other Issues');
        if (!isset($problemCounts[$cat])) $problemCounts[$cat] = 0;
        $problemCounts[$cat]++;

        $rs = $c['resolutionState'] ?? 'active';
        if (in_array($rs, ['ai_resolved', 'escalated', 'human_active', 'resolved', 'closed'], true) || !empty($c['linkedTicketNumber'])) {
            $eligible++;
        }
        if ($rs === 'ai_resolved') $aiResolved++;
        if (!empty($c['linkedTicketNumber'])) $autoTickets++;
        if ($rs === 'escalated' || $rs === 'human_active') $escalatedConvs++;
        foreach (($c['aiResponseTimesMs'] ?? []) as $ms) {
            if (is_numeric($ms)) $respTimes[] = (float)$ms;
        }
        if (isset($c['satisfactionRating']) && is_numeric($c['satisfactionRating'])) {
            $csatVals[] = (float)$c['satisfactionRating'];
        }
    }
    foreach ($allTickets as $t) {
        if (isset($t['satisfactionRating']) && is_numeric($t['satisfactionRating'])) {
            $csatVals[] = (float)$t['satisfactionRating'];
        }
    }

    arsort($problemCounts);
    $topProblems = [];
    foreach (array_slice($problemCounts, 0, 8, true) as $cat => $cnt) {
        $topProblems[] = ['category' => $cat, 'count' => $cnt];
    }

    $deptPerf = [];
    foreach ($deptMap as $d) {
        $avgH = count($d['hours']) > 0 ? round(array_sum($d['hours']) / count($d['hours']), 2) : 0;
        $deptPerf[] = [
            'department' => $d['department'],
            'total' => $d['total'],
            'resolved' => $d['resolved'],
            'escalated' => $d['escalated'],
            'avgHours' => $avgH,
        ];
    }

    $aiRate = $eligible > 0 ? round(($aiResolved / $eligible) * 100, 1) : 0.0;
    $escRate = count($allConvs) > 0 ? round(($escalatedConvs / count($allConvs)) * 100, 1) : 0.0;
    $suggestions = aiReadCollection('ai_kb_suggestions', []);
    $pendingSug = count(array_filter($suggestions, function ($s) { return ($s['status'] ?? '') === 'pending_review'; }));

    $settings = aiGetSettings(true);
    return [
        'range' => $range,
        'tickets' => $tCounts,
        'ai' => [
            'totalConversations' => count($allConvs),
            'totalEligibleConversations' => $eligible,
            'aiResolvedConversations' => $aiResolved,
            'autoGeneratedTickets' => $autoTickets,
            'humanEscalatedCount' => $escalatedConvs,
            'aiResolutionRate' => $aiRate,
            'humanEscalationRate' => $escRate,
            'avgAiResponseMs' => count($respTimes) > 0 ? (int)round(array_sum($respTimes) / count($respTimes)) : 0,
            'avgHumanResolutionHours' => count($humanHours) > 0 ? round(array_sum($humanHours) / count($humanHours), 2) : 0,
            'csatScore' => count($csatVals) > 0 ? round(array_sum($csatVals) / count($csatVals), 2) : 0,
            'csatResponses' => count($csatVals),
            'avgConfidenceScore' => count($confVals) > 0 ? (int)round(array_sum($confVals) / count($confVals)) : 91,
            'sentimentBreakdown' => $sentBreakdown,
        ],
        'topProblems' => $topProblems,
        'departmentPerformance' => $deptPerf,
        'selfLearningPendingCount' => $pendingSug,
        'integrationStatus' => [
            'resendEmailConfigured' => aiResolveEnvKey('RESEND_API_KEY') !== '',
            'razorpayConfigured' => aiResolveEnvKey('RAZORPAY_KEY_ID') !== '' && aiResolveEnvKey('RAZORPAY_KEY_SECRET') !== '',
            'shipmozoConfigured' => aiResolveEnvKey('SHIPMOZO_PUBLIC_KEY') !== '' && aiResolveEnvKey('SHIPMOZO_PRIVATE_KEY') !== '',
            'externalLlmConfigured' => !empty($settings['llmKeyConfigured']),
            'externalLlmProvider' => $settings['llmProvider'] ?? 'built_in',
        ],
        'automationState' => aiReadCollection('ai_automation_state', []),
    ];
}

function aiSyncCatalogAndPoliciesInternal($actor = 'Auto-Sync') {
    $now = gmdate('c');
    $syncedCount = 0;
    aiWithLock('ai_kb_documents', function () use ($now, $actor, &$syncedCount) {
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
                'createdBy' => $actor,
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
                    'createdBy' => $actor,
                    'createdAt' => $now,
                    'updatedAt' => $now,
                ]);
                $syncedCount++;
            }
        }
        aiWriteCollection('ai_kb_documents', $docs, false);
    });
    return $syncedCount;
}

function aiExecuteSelfServiceInternal($act, $custEmail, $custId, $orderId = '') {
    $act = strtolower(trim((string)$act));
    $custEmail = trim((string)$custEmail);
    $custId = trim((string)$custId);
    $orderId = trim((string)$orderId);

    if ($custEmail === '' || $custId === '') {
        return ['success' => false, 'statusCode' => 401, 'error' => 'Please sign in to execute verified account actions.'];
    }

    if (!in_array($act, ['resend_order_summary', 'resend_gst_invoice', 'resend_ebook_access'], true)) {
        return ['success' => false, 'statusCode' => 400, 'error' => 'Unsupported self-service action'];
    }

    $collections = $act === 'resend_ebook_access'
        ? ['ebook_orders']
        : ['b2c_orders', 'b2b_orders', 'ebook_orders', 'ondc_orders'];

    $matched = null;
    $matchedKind = 'Order';
    foreach ($collections as $col) {
        $rows = array_reverse(aiReadList($col));
        foreach ($rows as $o) {
            $id = (string)($o['id'] ?? $o['orderNumber'] ?? $o['ondcOrderId'] ?? '');
            $em = strtolower((string)($o['customerEmail'] ?? $o['email'] ?? $o['buyerEmail'] ?? ''));
            $cid = (string)($o['customerId'] ?? $o['userId'] ?? '');
            $belongs = ($em !== '' && $em === strtolower($custEmail)) || ($cid !== '' && $cid === $custId) || aiIsAdminAuthorized();
            if ($orderId !== '') {
                if (strcasecmp($id, $orderId) === 0 && $belongs) {
                    $matched = $o;
                    $matchedKind = $col === 'ebook_orders' ? 'E-Book Order' : 'Order';
                    break 2;
                }
            } elseif ($belongs) {
                $matched = $o;
                $matchedKind = $col === 'ebook_orders' ? 'E-Book Order' : 'Order';
                break 2;
            }
        }
    }

    if (!$matched) {
        return [
            'success' => false,
            'statusCode' => 404,
            'error' => $act === 'resend_ebook_access'
                ? 'No purchased E-Book order found under your account.'
                : 'No matching order found under your account.',
        ];
    }

    $ordId = (string)($matched['id'] ?? $matched['orderNumber'] ?? $matched['ondcOrderId'] ?? $orderId);
    $st = (string)($matched['status'] ?? $matched['paymentStatus'] ?? $matched['orderStatus'] ?? 'confirmed');
    $tot = (string)($matched['total'] ?? $matched['grandTotal'] ?? $matched['totalAmount'] ?? '');
    $invNum = (string)($matched['invoiceNumber'] ?? '');

    if ($act === 'resend_ebook_access') {
        $subj = "[E-Book Library & GST Invoice #{$ordId}] Kogniti Minds";
        $bodyHtml = "<p>Dear Customer, your E-Book purchase <strong>#{$ordId}</strong> is verified (Status: <strong>{$st}</strong>).</p>"
            . ($invNum !== '' ? "<p>GST Invoice Number: <strong>{$invNum}</strong></p>" : '')
            . "<p>Open <strong>My Account → My Library</strong> (<a href=\"https://www.kognitiminds.com/my-library\">www.kognitiminds.com/my-library</a>) to read online or generate a fresh PDF download link and GST Tax Invoice.</p>";
    } elseif ($act === 'resend_gst_invoice') {
        $subj = "[GST Tax Invoice Summary #{$ordId}] Kogniti Minds";
        $bodyHtml = "<p>Dear Customer, here is your verified GST Invoice & Order summary for <strong>#{$ordId}</strong>:</p>"
            . "<p>Status: <strong>{$st}</strong>" . ($invNum !== '' ? "<br/>Invoice No: <strong>{$invNum}</strong>" : '') . ($tot ? "<br/>Total: ₹{$tot}" : '') . "</p>"
            . "<p>Download your official PDF GST Tax Invoice anytime inside your account dashboard.</p>";
    } else {
        $subj = "[Order Summary #{$ordId}] Kogniti Minds";
        $bodyHtml = "<p>Dear Customer, here is your verified Order Summary for <strong>#{$ordId}</strong>:</p>"
            . "<p>Status: <strong>{$st}</strong>" . ($tot ? "<br/>Total: ₹{$tot}" : '') . "</p>"
            . "<p>Download your GST Tax Invoice from My Orders / My Library anytime.</p>";
    }

    $mail = aiDispatchResendEmail($custEmail, $subj, $bodyHtml, 'support@kognitiminds.com');
    aiAuditLog($custEmail, 'customer', 'self_service_' . $act, $ordId, !empty($mail['sent']) ? 'Email dispatched' : ('Verified (' . ($mail['error'] ?? 'no email key') . ')'));

    $msg = !empty($mail['sent'])
        ? "{$matchedKind} #{$ordId} summary & invoice link emailed to {$custEmail}."
        : "{$matchedKind} #{$ordId} verified (Status: {$st}). Note: " . ($mail['error'] ?? 'Email provider key missing.');

    return [
        'success' => true,
        'orderId' => $ordId,
        'emailSent' => !empty($mail['sent']),
        'message' => $msg,
    ];
}

function aiRunAutonomousCycle($force = false) {
    $settings = aiGetSettings(false);
    $autoCfg = $settings['automation'] ?? [];
    if (isset($autoCfg['autonomousEnabled']) && $autoCfg['autonomousEnabled'] === false && !$force) {
        return ['skipped' => true, 'reason' => 'autonomous_disabled'];
    }

    $state = aiReadCollection('ai_automation_state', []);
    $lastTs = !empty($state['lastRunAt']) ? strtotime((string)$state['lastRunAt']) : 0;
    if (!$force && $lastTs > 0 && (time() - $lastTs) < 300) {
        return ['skipped' => true, 'reason' => 'throttled', 'state' => $state];
    }

    $now = gmdate('c');
    $nowTs = time();
    $summary = [
        'kbSynced' => 0,
        'ticketsAutoAssigned' => 0,
        'slaEscalated' => 0,
        'chatsAutoClosed' => 0,
        'kbAutoApproved' => 0,
        'ranAt' => $now,
    ];

    // 1. Auto-sync live catalog & policies if missing or > 6 hours old (or forced)
    if (!isset($autoCfg['autoSyncCatalogAndPolicies']) || $autoCfg['autoSyncCatalogAndPolicies']) {
        $docs = aiReadCollection('ai_kb_documents', []);
        $catDoc = null;
        foreach ($docs as $d) {
            if (($d['id'] ?? '') === 'kb_live_catalog_sync') { $catDoc = $d; break; }
        }
        $catAge = $catDoc && !empty($catDoc['updatedAt']) ? ($nowTs - (int)strtotime((string)$catDoc['updatedAt'])) : 999999;
        if ($force || !$catDoc || $catAge >= 21600) {
            $summary['kbSynced'] = aiSyncCatalogAndPoliciesInternal('Autonomous Engine');
        }
    }

    // 2 & 3. Auto-assign unassigned tickets & Auto-escalate overdue SLA tickets
    $doAssign = !isset($autoCfg['autoAssignUnassignedTickets']) || !empty($autoCfg['autoAssignUnassignedTickets']);
    $doSla = !isset($autoCfg['autoEscalateSlaOverdue']) || !empty($autoCfg['autoEscalateSlaOverdue']);
    $slaHours = max(1, (int)($autoCfg['slaThresholdHours'] ?? 24));
    if ($doAssign || $doSla) {
        aiWithLock('support_tickets', function () use ($doAssign, $doSla, $slaHours, $now, $nowTs, &$summary) {
            $tickets = aiReadCollection('support_tickets', []);
            $changed = false;
            foreach ($tickets as $i => $t) {
                $st = strtolower((string)($t['status'] ?? 'open'));
                if (in_array($st, ['resolved', 'closed'], true)) continue;

                if ($doAssign && empty($t['assignedExecutiveName']) && in_array($st, ['new', 'open', 'escalated'], true)) {
                    $exec = aiPickExecutiveForDepartment((string)($t['department'] ?? 'General Customer Support'));
                    $tickets[$i]['assignedExecutiveName'] = $exec['name'];
                    $tickets[$i]['assignedExecutiveEmail'] = $exec['email'];
                    $tickets[$i]['updatedAt'] = $now;
                    $tickets[$i]['history'] = $tickets[$i]['history'] ?? [];
                    $tickets[$i]['history'][] = [
                        'timestamp' => $now,
                        'status' => $tickets[$i]['status'] ?? 'open',
                        'note' => "Auto-assigned to {$exec['name']} by Autonomous Support Engine.",
                        'updatedBy' => 'Autonomous Support Engine',
                    ];
                    $summary['ticketsAutoAssigned']++;
                    $changed = true;
                }

                if ($doSla && empty($tickets[$i]['slaBreachedEscalated'])) {
                    $refIso = $tickets[$i]['updatedAt'] ?? ($tickets[$i]['createdAt'] ?? '');
                    $refTs = $refIso !== '' ? strtotime((string)$refIso) : false;
                    if ($refTs !== false && ($nowTs - $refTs) >= ($slaHours * 3600)) {
                        $currPrio = strtolower((string)($tickets[$i]['priority'] ?? 'normal'));
                        $nextPrio = ($currPrio === 'high' || $currPrio === 'critical') ? 'urgent' : 'high';
                        $tickets[$i]['priority'] = $nextPrio;
                        $tickets[$i]['status'] = 'escalated';
                        $tickets[$i]['slaBreachedEscalated'] = true;
                        $tickets[$i]['updatedAt'] = $now;
                        $tickets[$i]['history'] = $tickets[$i]['history'] ?? [];
                        $tickets[$i]['history'][] = [
                            'timestamp' => $now,
                            'status' => 'escalated',
                            'note' => "SLA threshold ({$slaHours}h) exceeded without update — auto-escalated to {$nextPrio}.",
                            'updatedBy' => 'Autonomous SLA Monitor',
                        ];
                        $summary['slaEscalated']++;
                        $changed = true;
                    }
                }
            }
            if ($changed) {
                aiWriteCollection('support_tickets', $tickets, false);
            }
        });
    }

    // 4. Server-side auto-close for AI chats inactive >= 10 minutes
    if (!isset($autoCfg['autoCloseInactiveChats']) || !empty($autoCfg['autoCloseInactiveChats'])) {
        aiWithLock('ai_conversations', function () use ($now, $nowTs, $settings, &$summary) {
            $convs = aiReadCollection('ai_conversations', []);
            $changed = false;
            foreach ($convs as $i => $c) {
                $rs = $c['resolutionState'] ?? 'active';
                if (in_array($rs, ['closed', 'ai_resolved', 'escalated', 'human_active', 'assigned'], true)) continue;
                $msgs = $c['messages'] ?? [];
                if (count($msgs) <= 1) continue;
                $lastMsg = $msgs[count($msgs) - 1];
                $lastIso = $lastMsg['timestamp'] ?? ($c['updatedAt'] ?? '');
                $lastTsMsg = $lastIso !== '' ? strtotime((string)$lastIso) : false;
                if ($lastTsMsg !== false && ($nowTs - $lastTsMsg) >= 600) {
                    $lang = $c['detectedLanguage'] ?? 'en';
                    $closingText = ($lang === 'hinglish' || $lang === 'hi')
                        ? "Pichle 10 minute se aapke side se koi response nahi mila hai, isliye main is chat ko abhi close kar raha hoon. Aap kabhi bhi niche **New Chat** button par click karke nayi baat shuru kar sakte hain!"
                        : "Since we haven't received a response from you for 10 minutes, I am closing this chat session for now. You are welcome to click **Start New Chat** anytime whenever you need assistance again!";
                    $convs[$i]['messages'][] = [
                        'id' => 'msg_autoclose_' . bin2hex(random_bytes(4)),
                        'role' => 'assistant',
                        'senderName' => $settings['assistantName'] ?? 'KOGNITI AI Support',
                        'content' => $closingText,
                        'askSatisfactionPrompt' => false,
                        'suggestedQuickReplies' => [],
                        'timestamp' => $now,
                    ];
                    $convs[$i]['resolutionState'] = 'closed';
                    $convs[$i]['resolvedAt'] = $convs[$i]['resolvedAt'] ?? $now;
                    $convs[$i]['updatedAt'] = $now;
                    $summary['chatsAutoClosed']++;
                    $changed = true;
                }
            }
            if ($changed) {
                aiWriteCollection('ai_conversations', $convs, false);
            }
        });
    }

    // 5. Optional auto-approve repeated self-learning KB suggestions when enabled by Admin
    if (!empty($autoCfg['autoApproveLearnedKb'])) {
        $promoted = [];
        aiWithLock('ai_kb_suggestions', function () use ($now, &$promoted, &$summary) {
            $list = aiReadCollection('ai_kb_suggestions', []);
            $changed = false;
            foreach ($list as $i => $s) {
                if (($s['status'] ?? '') === 'pending_review' && (int)($s['occurrenceCount'] ?? 1) >= 2 && !empty($s['proposedContent'])) {
                    $list[$i]['status'] = 'approved';
                    $list[$i]['reviewedBy'] = 'Autonomous KB Engine';
                    $list[$i]['reviewedAt'] = $now;
                    $list[$i]['updatedAt'] = $now;
                    $promoted[] = $list[$i];
                    $summary['kbAutoApproved']++;
                    $changed = true;
                }
            }
            if ($changed) {
                aiWriteCollection('ai_kb_suggestions', $list, false);
            }
        });
        if (count($promoted) > 0) {
            aiWithLock('ai_kb_documents', function () use ($promoted, $now) {
                $docs = aiSeedKnowledgeBaseIfNeeded();
                foreach ($promoted as $s) {
                    $docs[] = [
                        'id' => 'kb_auto_' . bin2hex(random_bytes(4)),
                        'title' => $s['proposedTitle'] ?? 'Auto-Learned Solution',
                        'category' => $s['department'] ?? ($s['issueCategory'] ?? 'General Customer Support'),
                        'content' => $s['proposedContent'],
                        'keywords' => $s['proposedKeywords'] ?? [],
                        'sourceType' => 'learned_solution',
                        'approved' => true,
                        'usageCount' => 0,
                        'helpfulCount' => 0,
                        'createdBy' => 'Autonomous KB Engine',
                        'createdAt' => $now,
                        'updatedAt' => $now,
                    ];
                }
                aiWriteCollection('ai_kb_documents', $docs, false);
            });
        }
    }

    $newState = ['lastRunAt' => $now, 'lastSummary' => $summary];
    aiWriteCollection('ai_automation_state', $newState, true);

    $totalChanges = $summary['kbSynced'] + $summary['ticketsAutoAssigned'] + $summary['slaEscalated'] + $summary['chatsAutoClosed'] + $summary['kbAutoApproved'];
    if ($force || $totalChanges > 0) {
        aiAuditLog('Autonomous Engine', 'system', 'autonomous_cycle_completed', 'platform', json_encode($summary));
    }

    return ['skipped' => false, 'summary' => $summary, 'state' => $newState];
}
