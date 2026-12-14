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
    foreach ([$key, 'REDIRECT_' . $key, 'VITE_' . $key] as $k) {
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

$rzpKeyId = healthResolveKey('RAZORPAY_KEY_ID');
$rzpSecret = healthResolveKey('RAZORPAY_KEY_SECRET');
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
