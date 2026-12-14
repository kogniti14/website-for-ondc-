<?php
/**
 * Kogniti Minds - Firebase Auth Same-Origin Reverse Proxy (/__/auth/*)
 * Enables custom authDomain ("www.kognitiminds.com") on Hostinger LiteSpeed/Apache
 * per Firebase Auth best practices (Option 3: Proxy auth requests to firebaseapp.com).
 */

$rawPath = isset($_GET['_fb_auth_path']) ? (string)$_GET['_fb_auth_path'] : '';
$cleanPath = ltrim($rawPath, '/');

// Strictly validate allowed path characters and prevent traversal
if ($cleanPath === '' || strpos($cleanPath, '..') !== false || !preg_match('/^[a-zA-Z0-9_.\-\/]+$/', $cleanPath)) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Invalid auth proxy path.';
    exit;
}

$firebaseProjectDomain = 'kognitiminds-ondc.firebaseapp.com';

// Preserve original query string excluding internal rewrite param
$queryParams = $_GET;
unset($queryParams['_fb_auth_path']);
$qs = http_build_query($queryParams);
$targetUrl = 'https://' . $firebaseProjectDomain . '/__/auth/' . $cleanPath . ($qs !== '' ? '?' . $qs : '');

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$ch = curl_init($targetUrl);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HEADER, true);
curl_setopt($ch, CURLOPT_FOLLOWLOCATION, false);
curl_setopt($ch, CURLOPT_TIMEOUT, 20);

$forwardHeaders = [
    'X-Forwarded-Host: ' . ($_SERVER['HTTP_HOST'] ?? 'www.kognitiminds.com'),
    'X-Forwarded-Proto: https',
];
if (!empty($_SERVER['CONTENT_TYPE'])) {
    $forwardHeaders[] = 'Content-Type: ' . $_SERVER['CONTENT_TYPE'];
}
if (!empty($_SERVER['HTTP_USER_AGENT'])) {
    $forwardHeaders[] = 'User-Agent: ' . $_SERVER['HTTP_USER_AGENT'];
}

if ($method === 'POST') {
    curl_setopt($ch, CURLOPT_POST, true);
    $rawBody = file_get_contents('php://input');
    curl_setopt($ch, CURLOPT_POSTFIELDS, $rawBody !== false ? $rawBody : '');
} elseif ($method === 'HEAD') {
    curl_setopt($ch, CURLOPT_NOBODY, true);
}

curl_setopt($ch, CURLOPT_HTTPHEADER, $forwardHeaders);

$response = curl_exec($ch);
if ($response === false) {
    $err = curl_error($ch);
    curl_close($ch);
    http_response_code(502);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Auth proxy upstream error: ' . $err;
    exit;
}

$statusCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
curl_close($ch);

$rawHeaders = substr($response, 0, $headerSize);
$body = substr($response, $headerSize);

http_response_code($statusCode ?: 200);

$allowedResponseHeaders = ['content-type', 'cache-control', 'location', 'pragma', 'expires', 'x-content-type-options'];
foreach (explode("\r\n", $rawHeaders) as $hdrLine) {
    if (strpos($hdrLine, ':') === false) continue;
    list($hName, $hVal) = explode(':', $hdrLine, 2);
    $lowerName = strtolower(trim($hName));
    if (in_array($lowerName, $allowedResponseHeaders, true)) {
        header(trim($hName) . ': ' . trim($hVal));
    }
}

echo $body;
