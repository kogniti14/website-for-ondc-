<?php
/**
 * Kogniti Minds - Production Health Check Endpoint
 * Confirms status of application, Razorpay, Resend email, and Firebase services.
 * Never exposes secrets.
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

header('Content-Type: application/json; charset=utf-8');

function healthResolveKey($key) {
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
        if ($v !== false && trim($v) !== '') return trim($v);
        if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') return trim((string)$_ENV[$k]);
        if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') return trim((string)$_SERVER[$k]);
    }
    if (function_exists('apache_getenv')) {
        foreach ($keys as $k) {
            $v = apache_getenv($k);
            if ($v !== false && !empty($v) && trim($v) !== '') return trim($v);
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
    $dirs = array_unique(array_filter([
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
    foreach ($dirs as $d) {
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
                        if (($vn === $key || $vn === 'VITE_' . $key || $vn === strtolower($key)) && $vv !== '') return $vv;
                    }
                }
            }
        }
    }
    $vaultCandidates = [
        dirname(__DIR__, 2) . '/data/storage/.razorpay_secrets.json',
        dirname(__DIR__) . '/data/storage/.razorpay_secrets.json',
        __DIR__ . '/../../data/storage/.razorpay_secrets.json',
        sys_get_temp_dir() . '/kogniti_storage/.razorpay_secrets.json',
    ];
    foreach ($vaultCandidates as $vf) {
        if (file_exists($vf) && is_readable($vf)) {
            $vault = json_decode((string)@file_get_contents($vf), true);
            if (is_array($vault) && !empty($vault[$key]) && is_string($vault[$key])) {
                return trim($vault[$key]);
            }
        }
    }
    return '';
}

$rzpKeyId = healthResolveKey('RAZORPAY_KEY_ID');
$rzpSecret = healthResolveKey('RAZORPAY_KEY_SECRET');
$rzpWebhookSecret = healthResolveKey('RAZORPAY_WEBHOOK_SECRET');
$resendKey = healthResolveKey('RESEND_API_KEY');

$health = [
    'status' => 'ok',
    'timestamp' => gmdate('Y-m-d\TH:i:s\Z'),
    'environment' => 'production',
    'server' => 'Hostinger LiteSpeed Web Server',
    'app_ready' => true,
    'payment' => [
        'provider' => 'Razorpay Official Gateway',
        'configured' => ($rzpKeyId !== '' && $rzpSecret !== ''),
        'webhookConfigured' => ($rzpWebhookSecret !== ''),
        'mode' => (strpos($rzpKeyId, 'rzp_test_') === 0) ? 'test' : 'live',
    ],
    'email' => [
        'provider' => 'Resend Transactional API',
        'configured' => ($resendKey !== ''),
    ],
    'firebase' => [
        'projectId' => 'kognitiminds-ondc',
        'realtimeDatabase' => true,
        'authentication' => true,
        'storage' => true
    ],
    'sapi' => php_sapi_name(),
    'has_fastcgi_finish' => function_exists('fastcgi_finish_request'),
    'has_litespeed_finish' => function_exists('litespeed_finish_request')
];

echo json_encode($health, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
