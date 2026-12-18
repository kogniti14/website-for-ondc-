<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Production Shipmozo Logistics REST Endpoint
 * Actions:
 * - GET  ?action=config         -> Public safe status (configured, masked public key, active warehouse)
 * - GET  ?action=track          -> Real-time Shipmozo order & AWB tracking lookup (?orderId=...&awb=...)
 * - GET  ?action=settings       -> Admin-only settings, warehouses, masked keys & synced shipments ledger
 * - GET  ?action=warehouses     -> Admin-only live fetch from Shipmozo get-warehouses
 * - POST ?action=save_settings  -> Admin-only live key verification + secure server vault persistence
 * - POST ?action=test           -> Admin-only live connection test
 * - POST ?action=rates          -> Admin-only rate calculator across couriers
 * - POST ?action=push_order     -> Idempotent order push to Shipmozo (auto-triggered on Confirm / Ship)
 * - POST ?action=assign_courier -> Admin-only courier booking & AWB assignment
 * - POST ?action=cancel_order   -> Cancel Shipmozo shipment when order is cancelled/rejected
 */

require_once __DIR__ . '/shipmozo-lib.php';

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

function shipmozoAdminAuthorized() {
    $all = [];
    if (function_exists('getallheaders')) {
        foreach ((array)@getallheaders() as $k => $v) {
            $all[strtolower((string)$k)] = (string)$v;
        }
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
    $pubSrc = '';
    $privSrc = '';
    $pubKey = kmShipmozoResolveEnv('SHIPMOZO_PUBLIC_KEY', $pubSrc);
    $privKey = kmShipmozoResolveEnv('SHIPMOZO_PRIVATE_KEY', $privSrc);
    $configured = ($pubKey !== '' && $privKey !== '');
    $settings = kmShipmozoGetSettings();

    if ($action === '' || $action === 'config' || $action === 'health') {
        echo json_encode([
            'success' => true,
            'service' => 'kogniti-shipmozo-logistics',
            'configured' => $configured,
            'enabled' => (bool)$settings['enabled'],
            'autoPushOnConfirm' => (bool)$settings['autoPushOnConfirm'],
            'autoAssignCourierOnShip' => (bool)$settings['autoAssignCourierOnShip'],
            'publicKeyMasked' => kmShipmozoMaskKey($pubKey),
            'warehouseId' => (int)$settings['warehouseId'],
            'warehouseLabel' => $settings['warehouseLabel'],
            'timestamp' => gmdate('c'),
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($action === 'track') {
        $orderId = trim((string)($_GET['orderId'] ?? $_GET['order_id'] ?? ''));
        $awb = trim((string)($_GET['awb'] ?? $_GET['awb_number'] ?? ''));
        if ($orderId === '' && $awb === '') {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'orderId or awb parameter is required.']);
            exit;
        }
        $track = kmShipmozoTrackOrder($orderId, $awb);
        echo json_encode($track, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($action === 'settings' || $action === 'shipments') {
        if (!shipmozoAdminAuthorized()) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
            exit;
        }
        $whRes = $configured ? kmShipmozoGetWarehouses() : ['ok' => false, 'data' => []];
        $warehouses = ($whRes['ok'] && is_array($whRes['data'])) ? $whRes['data'] : [];
        $ledger = kmShipmozoReadJson('shipmozo_orders', false);
        echo json_encode([
            'success' => true,
            'configured' => $configured,
            'publicKeySource' => $pubSrc,
            'privateKeySource' => $privSrc,
            'publicKeyMasked' => kmShipmozoMaskKey($pubKey),
            'privateKeyMasked' => kmShipmozoMaskKey($privKey),
            'settings' => $settings,
            'warehouses' => $warehouses,
            'shipments' => is_array($ledger) ? array_values($ledger) : [],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    if ($action === 'warehouses') {
        if (!shipmozoAdminAuthorized()) {
            http_response_code(401);
            echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
            exit;
        }
        $whRes = kmShipmozoGetWarehouses();
        if (!$whRes['ok']) {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => $whRes['error'] ?: 'Failed to fetch Shipmozo warehouses.']);
            exit;
        }
        echo json_encode([
            'success' => true,
            'warehouses' => is_array($whRes['data']) ? $whRes['data'] : [],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Unknown GET action: ' . htmlspecialchars($action)]);
    exit;
}

$raw = file_get_contents('php://input');
$body = json_decode((string)$raw, true);
if (!is_array($body)) $body = [];
$postAction = strtolower(trim((string)($action ?: ($body['action'] ?? ''))));

if ($postAction === 'save_settings') {
    if (!shipmozoAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
        exit;
    }

    $currPub = kmShipmozoResolveEnv('SHIPMOZO_PUBLIC_KEY');
    $currPriv = kmShipmozoResolveEnv('SHIPMOZO_PRIVATE_KEY');
    $newPub = trim((string)($body['publicKey'] ?? $currPub));
    $newPriv = trim((string)($body['privateKey'] ?? $currPriv));

    if ($newPub === '' || $newPriv === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Both Shipmozo Public Key and Private Key are required.']);
        exit;
    }

    // Verify keys live against Shipmozo API before persisting
    $whCheck = kmShipmozoGetWarehouses(['publicKey' => $newPub, 'privateKey' => $newPriv]);
    if (!$whCheck['ok']) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Shipmozo API rejected these credentials: ' . ($whCheck['error'] ?: 'Invalid key pair'),
        ]);
        exit;
    }

    kmShipmozoSaveSecrets($newPub, $newPriv);
    $settingsInput = $body['settings'] ?? $body;
    $warehouses = is_array($whCheck['data']) ? $whCheck['data'] : [];
    if (empty($settingsInput['warehouseId']) && !empty($warehouses)) {
        // Prefer Kogniti Minds Noida warehouse if listed, otherwise Shipmozo default
        $picked = $warehouses[0];
        foreach ($warehouses as $w) {
            if (stripos((string)($w['name'] ?? ''), 'Kogniti') !== false) {
                $picked = $w;
                break;
            }
            if (strtoupper((string)($w['default'] ?? '')) === 'YES') {
                $picked = $w;
            }
        }
        $settingsInput['warehouseId'] = (int)($picked['id'] ?? 80432);
        $settingsInput['warehouseLabel'] = trim(($picked['name'] ?? 'Warehouse') . ' (' . ($picked['city'] ?? '') . ' - ' . ($picked['pincode'] ?? '') . ')');
        $settingsInput['pickupPincode'] = (string)($picked['pincode'] ?? '201306');
    }

    $saved = kmShipmozoSaveSettings($settingsInput);
    echo json_encode([
        'success' => true,
        'verified' => true,
        'configured' => true,
        'publicKeyMasked' => kmShipmozoMaskKey($newPub),
        'privateKeyMasked' => kmShipmozoMaskKey($newPriv),
        'warehouses' => $warehouses,
        'settings' => $saved,
        'message' => 'Shipmozo live API credentials verified and saved securely on server.',
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'test') {
    if (!shipmozoAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
        exit;
    }
    $whRes = kmShipmozoGetWarehouses();
    if (!$whRes['ok']) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => $whRes['error'] ?: 'Shipmozo connection failed']);
        exit;
    }
    echo json_encode([
        'success' => true,
        'message' => 'Connected cleanly to live Shipmozo API!',
        'warehouseCount' => is_array($whRes['data']) ? count($whRes['data']) : 0,
        'warehouses' => $whRes['data'],
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'rates') {
    if (!shipmozoAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
        exit;
    }
    $res = kmShipmozoRateCalculator($body);
    if (!$res['ok']) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => $res['error'] ?: 'Rate calculator failed']);
        exit;
    }
    echo json_encode(['success' => true, 'rates' => $res['data']], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'push_order') {
    $orderPayload = is_array($body['order'] ?? null) ? $body['order'] : $body;
    $res = kmShipmozoPushOrder($orderPayload);
    if (empty($res['success']) && empty($res['skipped'])) {
        http_response_code(400);
    }
    echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'assign_courier') {
    if (!shipmozoAdminAuthorized()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized: Admin access required.']);
        exit;
    }
    $orderRef = trim((string)($body['shipmozoOrderId'] ?? $body['orderNumber'] ?? $body['orderId'] ?? ''));
    $courierId = trim((string)($body['courierId'] ?? ''));
    $orderInput = is_array($body['order'] ?? null) ? $body['order'] : null;
    $res = kmShipmozoAssignCourier($orderRef, $courierId, $orderInput);
    if (empty($res['success'])) {
        http_response_code(400);
    }
    echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'cancel_order') {
    $orderRef = trim((string)($body['shipmozoOrderId'] ?? $body['orderNumber'] ?? $body['orderId'] ?? ''));
    if ($orderRef === '') {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Order reference required.']);
        exit;
    }
    $res = kmShipmozoCancelOrder($orderRef);
    echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($postAction === 'track') {
    $orderId = trim((string)($body['orderId'] ?? $body['order_id'] ?? ''));
    $awb = trim((string)($body['awb'] ?? $body['awb_number'] ?? ''));
    echo json_encode(kmShipmozoTrackOrder($orderId, $awb), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

http_response_code(400);
echo json_encode(['success' => false, 'error' => 'Unsupported action: ' . htmlspecialchars($postAction)]);
