<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Order Alerts & WhatsApp Configuration REST Endpoint
 * Serves:
 * - POST ?action=notify       -> Dispatches Email + WhatsApp order alerts (B2C/B2B/ONDC/E-Book)
 * - GET  ?action=settings     -> Admin-only settings & recent alert logs
 * - POST ?action=save_settings -> Admin-only update of Email & WhatsApp automation provider
 * - POST ?action=test         -> Admin-only test Email + WhatsApp push check
 */

require_once __DIR__ . '/order-alert-lib.php';

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && (strpos($origin, 'kognitiminds.com') !== false || strpos($origin, 'localhost') !== false || strpos($origin, '127.0.0.1') !== false)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header('Access-Control-Allow-Origin: *');
}
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, Accept, Origin, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function alertAdminAuthorized() {
    $all = [];
    if (function_exists('getallheaders')) {
        foreach ((array)@getallheaders() as $k => $v) $all[strtolower((string)$k)] = (string)$v;
    }
    $auth = strtolower($all['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    $roleHdr = strtolower($all['x-admin-role'] ?? $_SERVER['HTTP_X_ADMIN_ROLE'] ?? $_SERVER['REDIRECT_HTTP_X_ADMIN_ROLE'] ?? '');
    $qRole = strtolower((string)($_GET['admin_role'] ?? $_GET['role'] ?? ''));
    return (
        strpos($auth, 'super_admin') !== false ||
        strpos($auth, 'admin') !== false ||
        $roleHdr === 'super_admin' ||
        $roleHdr === 'admin' ||
        $qRole === 'super_admin' ||
        $qRole === 'admin'
    );
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string)($_GET['action'] ?? '')));

if ($method === 'GET') {
    if ($action === 'settings' || $action === 'logs') {
        if (!alertAdminAuthorized()) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required']);
            exit;
        }
        $settings = kmGetOrderAlertSettings();
        $logFile = kmAlertStorageDir() . '/order_alert_logs.json';
        $logs = file_exists($logFile) ? (json_decode((string)@file_get_contents($logFile), true) ?: []) : [];
        echo json_encode([
            'success' => true,
            'settings' => $settings,
            'logs' => is_array($logs) ? array_values($logs) : [],
            'resendConfigured' => kmAlertResolveEnv('RESEND_API_KEY') !== '',
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    echo json_encode([
        'status' => 'ok',
        'service' => 'kogniti-order-alerts',
        'resendConfigured' => kmAlertResolveEnv('RESEND_API_KEY') !== '',
        'timestamp' => gmdate('c'),
    ]);
    exit;
}

$body = json_decode((string)file_get_contents('php://input'), true);
if (!is_array($body)) $body = [];
$postAction = strtolower(trim((string)($action ?: ($body['action'] ?? 'notify'))));

if ($postAction === 'save_settings') {
    if (!alertAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required']);
        exit;
    }
    $saved = kmSaveOrderAlertSettings($body['settings'] ?? $body);
    echo json_encode(['success' => true, 'settings' => $saved], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'test') {
    if (!alertAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required']);
        exit;
    }
    $res = dispatchOrderSaleAlerts([
        'orderId' => 'test_' . time(),
        'orderNumber' => 'KM-TEST-' . date('His'),
        'orderType' => 'b2c',
        'customerName' => 'Test Customer (Admin Alert Check)',
        'customerEmail' => 'support@kognitiminds.com',
        'customerPhone' => '+91 9931648595',
        'totalAmount' => 289.00,
        'itemsSummary' => '1x Kogniti AgroPrint 75 GSM Copier Paper (Test Alert)',
        'paymentId' => 'pay_test_verification',
        'shippingCity' => 'Greater Noida, Uttar Pradesh',
    ], true);
    echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Default: POST notify for new B2C / B2B / ONDC / E-Book order
$orderNumber = trim((string)($body['orderNumber'] ?? $body['orderId'] ?? ''));
if ($orderNumber === '') {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'orderNumber is required']);
    exit;
}
$res = dispatchOrderSaleAlerts($body, false);
echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
