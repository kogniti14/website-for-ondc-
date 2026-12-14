<?php
/**
 * KOGNITI MINDS - Production PHP Payment Gateway Dispatcher (Razorpay)
 * Mirrors server/routes/paymentRouter.js for Hostinger LiteSpeed / Apache hosting.
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Razorpay-Signature');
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

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$raw = file_get_contents('php://input');
$body = json_decode($raw, true) ?: [];

$keyId = payResolveEnv('RAZORPAY_KEY_ID');
$keySecret = payResolveEnv('RAZORPAY_KEY_SECRET');
$webhookSecret = payResolveEnv('RAZORPAY_WEBHOOK_SECRET');

if ($method === 'GET' && $action === 'config') {
    echo json_encode([
        'keyId' => $keyId,
        'mode' => (strpos($keyId, 'rzp_test_') === 0) ? 'test' : 'live',
        'merchantName' => 'Kogniti Minds Private Limited',
        'themeColor' => '#0F172A',
        'currency' => 'INR',
    ]);
    exit;
}

if ($method === 'POST' && $action === 'create-order') {
    $amount = (float)($body['amount'] ?? 0);
    if ($amount <= 0) {
        http_response_code(400);
        echo json_encode(['error' => 'Valid numeric payment amount is required.']);
        exit;
    }
    $amountPaise = (int)round($amount * 100);
    $receipt = substr((string)($body['orderNumber'] ?? ('KM-ORD-' . time())), 0, 40);

    if ($keyId !== '' && $keySecret !== '') {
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
    }

    http_response_code(502);
    echo json_encode(['success' => false, 'error' => 'Failed to create Razorpay order on server.']);
    exit;
}

if ($method === 'POST' && $action === 'verify') {
    $rzpOrderId = (string)($body['razorpay_order_id'] ?? '');
    $rzpPaymentId = (string)($body['razorpay_payment_id'] ?? '');
    $rzpSignature = (string)($body['razorpay_signature'] ?? '');
    if ($rzpPaymentId === '' || $rzpOrderId === '' || $rzpSignature === '' || $keySecret === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'verified' => false, 'error' => 'Missing payment verification parameters.']);
        exit;
    }
    $expected = hash_hmac('sha256', $rzpOrderId . '|' . $rzpPaymentId, $keySecret);
    $verified = hash_equals($expected, $rzpSignature);
    echo json_encode([
        'success' => $verified,
        'verified' => $verified,
        'paymentId' => $rzpPaymentId,
        'orderId' => $rzpOrderId,
        'message' => $verified ? 'Payment verified successfully by server.' : 'Signature verification failed.',
    ]);
    exit;
}

if ($method === 'POST' && $action === 'webhook') {
    $sig = $_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '';
    if ($webhookSecret !== '' && (!$sig || !hash_equals(hash_hmac('sha256', $raw, $webhookSecret), $sig))) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid webhook signature']);
        exit;
    }
    echo json_encode(['status' => 'ok']);
    exit;
}

http_response_code(400);
echo json_encode(['error' => 'Invalid payment action']);
