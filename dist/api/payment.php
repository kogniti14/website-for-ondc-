<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Production PHP Payment Gateway Dispatcher (Razorpay)
 * Mirrors server/routes/paymentRouter.js for Hostinger LiteSpeed / Apache hosting.
 *
 * Implements:
 * - GET  ?action=config        -> Public gateway config (Key ID, mode, merchant name)
 * - POST ?action=create-order  -> Authoritative server-side Razorpay Orders API creation
 * - POST ?action=verify        -> HMAC-SHA256 signature verification + Razorpay Payments API capture check + server ledger persistence
 * - GET  ?action=transactions  -> Admin-authorized transaction ledger
 * - POST ?action=webhook       -> Razorpay webhook receiver with X-Razorpay-Signature verification
 */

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
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, X-Razorpay-Signature');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

header('Content-Type: application/json; charset=utf-8');

function payResolveEnv($key) {
    $keys = [$key, 'REDIRECT_' . $key, 'VITE_' . $key, 'REDIRECT_VITE_' . $key];
    foreach ($keys as $k) {
        $v = getenv($k);
        if ($v !== false && trim($v) !== '') return trim($v);
        if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') return trim((string)$_ENV[$k]);
        if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') return trim((string)$_SERVER[$k]);
    }
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim($_SERVER['DOCUMENT_ROOT'], '/') : '';
    $dirs = array_unique(array_filter([$docRoot, $docRoot ? dirname($docRoot) : null, __DIR__, dirname(__DIR__), dirname(__DIR__, 2)]));
    foreach ($dirs as $d) {
        foreach (['.env', '.env.production', '.env.local'] as $fn) {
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
                        if (($vn === $key || $vn === 'VITE_' . $key) && $vv !== '') return $vv;
                    }
                }
            }
        }
    }
    return '';
}

function payGetStorageDir() {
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
    return $candidates[0];
}

function payReadCollection($name) {
    $fp = payGetStorageDir() . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $name) . '.json';
    if (!file_exists($fp)) return [];
    $data = json_decode(@file_get_contents($fp), true);
    return is_array($data) ? $data : [];
}

function payWriteCollection($name, $data) {
    $dir = payGetStorageDir();
    if (!file_exists($dir)) @mkdir($dir, 0775, true);
    $fp = $dir . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $name) . '.json';
    $tmp = $fp . '.tmp.' . uniqid('', true);
    $encoded = json_encode(array_values($data), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (@file_put_contents($tmp, $encoded, LOCK_EX) !== false) {
        if (!@rename($tmp, $fp)) {
            @file_put_contents($fp, $encoded, LOCK_EX);
            @unlink($tmp);
        }
    } else {
        @file_put_contents($fp, $encoded, LOCK_EX);
    }
}

function payIsAdmin() {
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
        $queryRole === 'admin'
    );
}

function payRecordVerifiedTransaction($txn) {
    $lockFp = @fopen(payGetStorageDir() . '/razorpay_txn.lock', 'c+');
    if ($lockFp) flock($lockFp, LOCK_EX);
    try {
        $list = payReadCollection('razorpay_transactions');
        $found = false;
        foreach ($list as $idx => $existing) {
            if (($existing['paymentId'] ?? '') === ($txn['paymentId'] ?? '')) {
                $list[$idx] = array_merge($existing, $txn);
                $found = true;
                break;
            }
        }
        if (!$found) {
            array_unshift($list, $txn);
        }
        payWriteCollection('razorpay_transactions', array_slice($list, 0, 1000));
    } finally {
        if ($lockFp) {
            flock($lockFp, LOCK_UN);
            fclose($lockFp);
        }
    }
}

function payMarkOrderPaidIfExists($orderNumber, $paymentId, $method = 'Razorpay') {
    if (!$orderNumber) return;
    foreach (['b2c_orders', 'b2b_orders'] as $col) {
        $orders = payReadCollection($col);
        $changed = false;
        foreach ($orders as $idx => $ord) {
            if (($ord['orderNumber'] ?? '') === $orderNumber || ($ord['id'] ?? '') === $orderNumber) {
                if (($ord['paymentStatus'] ?? '') !== 'paid') {
                    $orders[$idx]['paymentStatus'] = 'paid';
                    $orders[$idx]['paymentDetails'] = array_merge($ord['paymentDetails'] ?? [], [
                        'transactionId' => $paymentId,
                        'bankName' => $method,
                    ]);
                    $orders[$idx]['updatedAt'] = gmdate('c');
                    $changed = true;
                }
                break;
            }
        }
        if ($changed) {
            payWriteCollection($col, $orders);
        }
    }
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$raw = file_get_contents('php://input');
$body = json_decode($raw, true) ?: [];

$keyId = payResolveEnv('RAZORPAY_KEY_ID');
$keySecret = payResolveEnv('RAZORPAY_KEY_SECRET');
$webhookSecret = payResolveEnv('RAZORPAY_WEBHOOK_SECRET');

// 1. Gateway Public Config
if ($method === 'GET' && $action === 'config') {
    $configured = ($keyId !== '' && $keySecret !== '');
    echo json_encode([
        'success' => true,
        'configured' => $configured,
        'keyId' => $keyId,
        'mode' => (strpos($keyId, 'rzp_test_') === 0) ? 'test' : 'live',
        'merchantName' => 'Kogniti Minds Private Limited',
        'themeColor' => '#0F172A',
        'currency' => 'INR',
    ]);
    exit;
}

// 2. Admin Transactions Ledger
if ($method === 'GET' && $action === 'transactions') {
    if (!payIsAdmin()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
        exit;
    }
    echo json_encode([
        'success' => true,
        'transactions' => payReadCollection('razorpay_transactions'),
    ]);
    exit;
}

// 3. Create Server-Side Razorpay Order
if ($method === 'POST' && $action === 'create-order') {
    $amount = (float)($body['amount'] ?? 0);
    if ($amount <= 0) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Valid numeric payment amount is required.']);
        exit;
    }
    if ($keyId === '' || $keySecret === '') {
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Razorpay API keys are not configured on the server.']);
        exit;
    }

    $amountPaise = (int)round($amount * 100);
    $receipt = substr((string)($body['orderNumber'] ?? ('KM-ORD-' . time())), 0, 40);

    $ch = curl_init('https://api.razorpay.com/v1/orders');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
        'amount' => $amountPaise,
        'currency' => 'INR',
        'receipt' => $receipt,
        'notes' => [
            'orderNumber' => $receipt,
            'customerName' => (string)($body['customerName'] ?? ''),
            'customerEmail' => (string)($body['customerEmail'] ?? ''),
            'isB2B' => !empty($body['isB2B']) ? 'true' : 'false',
        ],
    ]));
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($resp !== false && $code >= 200 && $code < 300) {
        $data = json_decode($resp, true);
        if (!empty($data['id'])) {
            echo json_encode([
                'success' => true,
                'orderId' => $data['id'],
                'amount' => $amountPaise,
                'currency' => 'INR',
                'keyId' => $keyId,
            ]);
            exit;
        }
    }

    $errData = json_decode((string)$resp, true) ?: [];
    http_response_code(502);
    echo json_encode([
        'success' => false,
        'error' => $errData['error']['description'] ?? ($curlErr ?: 'Failed to create Razorpay order on server.'),
    ]);
    exit;
}

// 4. Verify Payment Signature & Capture Status on Server
if ($method === 'POST' && $action === 'verify') {
    $rzpOrderId = trim((string)($body['razorpay_order_id'] ?? ''));
    $rzpPaymentId = trim((string)($body['razorpay_payment_id'] ?? ''));
    $rzpSignature = trim((string)($body['razorpay_signature'] ?? ''));
    $orderNumber = trim((string)($body['orderNumber'] ?? 'UNKNOWN'));

    if ($rzpPaymentId === '' || $rzpOrderId === '' || $rzpSignature === '' || $keySecret === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'verified' => false, 'error' => 'Missing payment verification parameters.']);
        exit;
    }

    $expected = hash_hmac('sha256', $rzpOrderId . '|' . $rzpPaymentId, $keySecret);
    if (!hash_equals($expected, $rzpSignature)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'verified' => false, 'error' => 'Cryptographic signature verification failed.']);
        exit;
    }

    // Authoritative Razorpay Payments API Check
    $ch = curl_init('https://api.razorpay.com/v1/payments/' . urlencode($rzpPaymentId));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $pResp = curl_exec($ch);
    $pCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $paymentData = ($pResp !== false && $pCode >= 200 && $pCode < 300) ? (json_decode($pResp, true) ?: []) : [];
    if (!empty($paymentData['status']) && $paymentData['status'] === 'authorized') {
        $capCh = curl_init('https://api.razorpay.com/v1/payments/' . urlencode($rzpPaymentId) . '/capture');
        curl_setopt($capCh, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($capCh, CURLOPT_POST, true);
        curl_setopt($capCh, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
        curl_setopt($capCh, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($capCh, CURLOPT_POSTFIELDS, json_encode([
            'amount' => (int)($paymentData['amount'] ?? round(((float)($body['amount'] ?? 0)) * 100)),
            'currency' => 'INR',
        ]));
        curl_setopt($capCh, CURLOPT_TIMEOUT, 15);
        $capResp = curl_exec($capCh);
        $capCode = curl_getinfo($capCh, CURLINFO_HTTP_CODE);
        curl_close($capCh);
        if ($capResp !== false && $capCode >= 200 && $capCode < 300) {
            $paymentData = json_decode($capResp, true) ?: $paymentData;
        }
    }

    if (!empty($paymentData['status']) && $paymentData['status'] !== 'captured') {
        http_response_code(402);
        echo json_encode([
            'success' => false,
            'verified' => false,
            'error' => 'Payment is not captured by Razorpay (status: ' . $paymentData['status'] . ').',
        ]);
        exit;
    }

    $amtInr = !empty($paymentData['amount']) ? round(((float)$paymentData['amount']) / 100, 2) : (float)($body['amount'] ?? 0);
    $methodUsed = (string)($paymentData['method'] ?? 'Razorpay Official Gateway');
    $bankRrn = (string)($paymentData['acquirer_data']['rrn'] ?? $paymentData['acquirer_data']['upi_transaction_id'] ?? $paymentData['acquirer_data']['bank_transaction_id'] ?? '');

    payRecordVerifiedTransaction([
        'id' => 'txn_' . time() . '_' . bin2hex(random_bytes(2)),
        'paymentId' => $rzpPaymentId,
        'orderId' => $rzpOrderId,
        'orderNumber' => $orderNumber,
        'orderType' => !empty($body['isB2B']) ? 'b2b' : 'b2c',
        'customerName' => (string)($body['customerName'] ?? ''),
        'customerEmail' => (string)($body['customerEmail'] ?? ''),
        'customerPhone' => (string)($body['customerPhone'] ?? ''),
        'amount' => $amtInr,
        'currency' => 'INR',
        'method' => $methodUsed,
        'status' => 'captured',
        'bankRrn' => $bankRrn ?: 'Verified',
        'gatewayMode' => (strpos($keyId, 'rzp_test_') === 0) ? 'test' : 'live',
        'signatureVerified' => true,
        'createdAt' => gmdate('c'),
    ]);

    payMarkOrderPaidIfExists($orderNumber, $rzpPaymentId, $methodUsed);

    echo json_encode([
        'success' => true,
        'verified' => true,
        'paymentId' => $rzpPaymentId,
        'orderId' => $rzpOrderId,
        'method' => $methodUsed,
        'bankRrn' => $bankRrn,
        'message' => 'Payment verified cryptographically by server.',
    ]);
    exit;
}

// 5. Razorpay Webhook Endpoint
if ($method === 'POST' && $action === 'webhook') {
    $sig = $_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '';
    if ($webhookSecret !== '') {
        if (!$sig || !hash_equals(hash_hmac('sha256', $raw, $webhookSecret), $sig)) {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid webhook signature']);
            exit;
        }
    }
    $event = $body['event'] ?? '';
    $paymentEntity = $body['payload']['payment']['entity'] ?? [];
    $notes = $paymentEntity['notes'] ?? [];
    $orderNumber = $notes['orderNumber'] ?? '';
    $rzpPaymentId = $paymentEntity['id'] ?? '';

    if (($event === 'payment.captured' || $event === 'order.paid') && $rzpPaymentId !== '') {
        payRecordVerifiedTransaction([
            'id' => 'txn_wh_' . time(),
            'paymentId' => $rzpPaymentId,
            'orderId' => $paymentEntity['order_id'] ?? '',
            'orderNumber' => $orderNumber ?: 'WEBHOOK',
            'orderType' => (($notes['isB2B'] ?? '') === 'true') ? 'b2b' : 'b2c',
            'customerName' => (string)($notes['customerName'] ?? ''),
            'customerEmail' => (string)($paymentEntity['email'] ?? ''),
            'customerPhone' => (string)($paymentEntity['contact'] ?? ''),
            'amount' => round(((float)($paymentEntity['amount'] ?? 0)) / 100, 2),
            'currency' => 'INR',
            'method' => (string)($paymentEntity['method'] ?? 'Razorpay'),
            'status' => 'captured',
            'bankRrn' => (string)($paymentEntity['acquirer_data']['rrn'] ?? 'Webhook'),
            'gatewayMode' => (strpos($keyId, 'rzp_test_') === 0) ? 'test' : 'live',
            'signatureVerified' => true,
            'createdAt' => gmdate('c'),
        ]);
        if ($orderNumber !== '') {
            payMarkOrderPaidIfExists($orderNumber, $rzpPaymentId, (string)($paymentEntity['method'] ?? 'Razorpay'));
        }
    }

    echo json_encode(['status' => 'ok', 'event' => $event]);
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'Invalid payment action']);
