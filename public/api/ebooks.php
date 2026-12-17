<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Digital E-Books & Publications API
 * Production Hostinger LiteSpeed / Apache PHP Backend
 *
 * Implements:
 * - Sanitized public catalog, category filtering, search & sample preview
 * - Server-side price/GST calculation & Razorpay Order creation
 * - Cryptographic HMAC & Razorpay API payment verification + Webhook idempotency
 * - Atomic sequential GST Tax Invoice & Credit Note generation (pure PHP PDF 1.4)
 * - Private PDF storage, backup & recovery, HMAC expiring download URLs, rate limiting & audit logs
 * - Transactional emails via Resend API with PDF Tax Invoice attachments
 * - Full Admin management, analytics, refunds & review moderation
 */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && (
    strpos($origin, 'kognitiminds.com') !== false ||
    strpos($origin, 'localhost') !== false ||
    strpos($origin, '127.0.0.1') !== false
)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header("Access-Control-Allow-Origin: *");
}

header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, X-Razorpay-Signature, Accept, Origin, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');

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
$PRIVATE_PDF_DIR = $STORAGE_DIR . '/ebooks_private';
$BACKUP_PDF_DIR = $STORAGE_DIR . '/ebooks_backups';
$INVOICE_PDF_DIR = $STORAGE_DIR . '/ebooks_invoices';
$LOCK_DIR = $STORAGE_DIR . '/.locks';

foreach ([$PRIVATE_PDF_DIR, $BACKUP_PDF_DIR, $INVOICE_PDF_DIR, $LOCK_DIR] as $d) {
    if (!file_exists($d)) {
        @mkdir($d, 0755, true);
    }
}

// Ensure Apache/LiteSpeed denies any direct HTTP access inside data/storage
$storageHtaccess = dirname($STORAGE_DIR) . '/.htaccess';
if (!file_exists($storageHtaccess)) {
    @file_put_contents($storageHtaccess, "Order Allow,Deny\nDeny from all\n");
}
$storageInnerHtaccess = $STORAGE_DIR . '/.htaccess';
if (!file_exists($storageInnerHtaccess)) {
    @file_put_contents($storageInnerHtaccess, "Order Allow,Deny\nDeny from all\n");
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
    // Fallback: Server-only protected vault file (HTTP-blocked via .htaccess)
    $vaultCandidates = array_unique(array_filter([
        $STORAGE_DIR . '/.razorpay_secrets.json',
        dirname(__DIR__, 2) . '/data/storage/.razorpay_secrets.json',
        dirname(__DIR__) . '/data/storage/.razorpay_secrets.json',
        __DIR__ . '/../../data/storage/.razorpay_secrets.json',
        sys_get_temp_dir() . '/kogniti_storage/.razorpay_secrets.json',
    ]));
    foreach ($vaultCandidates as $vaultFile) {
        if (file_exists($vaultFile) && is_readable($vaultFile)) {
            $vault = json_decode((string)@file_get_contents($vaultFile), true);
            if (is_array($vault) && !empty($vault[$key]) && is_string($vault[$key])) {
                return trim($vault[$key]);
            }
        }
    }
    return '';
}

function getSigningSecret() {
    global $STORAGE_DIR;
    $envSecret = resolveEnvKey('EBOOK_SIGNING_SECRET');
    if ($envSecret !== '') return $envSecret;
    $rzpSecret = resolveEnvKey('RAZORPAY_KEY_SECRET');
    if ($rzpSecret !== '') return hash('sha256', 'km_ebook_hmac_' . $rzpSecret);

    $keyFile = $STORAGE_DIR . '/.ebook_signing_key';
    if (file_exists($keyFile)) {
        $val = trim((string)@file_get_contents($keyFile));
        if (strlen($val) >= 32) return $val;
    }
    $newKey = bin2hex(random_bytes(32));
    @file_put_contents($keyFile, $newKey, LOCK_EX);
    @chmod($keyFile, 0600);
    return $newKey;
}

function jsonResponse($data, $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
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
// 2. Atomic Collection Read/Write & File Locking
// ---------------------------------------------------------------------------

function getCollectionFile($name) {
    global $STORAGE_DIR;
    $clean = preg_replace('/[^a-zA-Z0-9_-]/', '', $name);
    return $STORAGE_DIR . '/' . $clean . '.json';
}

function readCollection($name, $isObject = false) {
    $fp = getCollectionFile($name);
    if (!file_exists($fp)) {
        $seedPath = __DIR__ . '/seeds/' . $name . '.json';
        if (file_exists($seedPath)) {
            $rawSeed = @file_get_contents($seedPath);
            $decodedSeed = json_decode($rawSeed, true);
            if (is_array($decodedSeed)) {
                writeCollection($name, $decodedSeed, $isObject);
                return $decodedSeed;
            }
        }
        return [];
    }
    $raw = @file_get_contents($fp);
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) return [];
    if ($isObject && isset($decoded[0]) && count($decoded) === 1 && is_array($decoded[0])) {
        return $decoded[0];
    }
    return $decoded;
}

function writeCollection($name, $data, $isObject = false) {
    global $STORAGE_DIR;
    $fp = getCollectionFile($name);
    $payload = ($isObject && is_array($data) && empty($data)) ? new stdClass() : ($isObject ? $data : array_values($data));
    $encoded = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    try {
        $suffix = bin2hex(random_bytes(8));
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
    @chmod($fp, 0664);
    if (in_array($name, ['ebook_orders', 'ebook_order_items', 'ebook_reviews'], true)) {
        $cacheFile = rtrim($STORAGE_DIR, '/') . '/.cache/storefront_metrics.cache.json';
        if (file_exists($cacheFile)) {
            @unlink($cacheFile);
        }
    }
    if (function_exists('header')) {
        @header('X-LiteSpeed-Purge: *');
    }
}

function withLock($lockName, $callback) {
    global $LOCK_DIR;
    $lockFile = $LOCK_DIR . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $lockName) . '.lock';
    $fp = fopen($lockFile, 'c+');
    if (!$fp) {
        return $callback();
    }
    flock($fp, LOCK_EX);
    try {
        return $callback();
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

// ---------------------------------------------------------------------------
// 3. Company Master, Indian GST State Codes & Tax Utilities
// ---------------------------------------------------------------------------

function getCompanyDetails() {
    $default = [
        'legal_name' => 'KOGNITI MINDS PRIVATE LIMITED',
        'cin' => 'U46496UP2024PTC213997',
        'pan' => 'AALCK4750F',
        'gstin' => '09AALCK4750F1ZC',
        'gst_state' => 'Uttar Pradesh',
        'gst_state_code' => '09',
        'address_line_1' => 'Panchsheel Green 2, Greater Noida West',
        'address_line_2' => 'Sector 16B',
        'city' => 'Greater Noida West',
        'state' => 'Uttar Pradesh',
        'country' => 'India',
        'pincode' => '201306',
        'support_email' => 'support@kognitiminds.com',
        'accounts_email' => 'accounts@kognitiminds.com',
        'support_phone' => '+91 99991 44474',
        'website' => 'https://www.kognitiminds.com',
    ];
    $saved = readCollection('company_settings', true);
    if (is_array($saved) && !empty($saved)) {
        return array_merge($default, $saved);
    }
    return $default;
}

function getIndianStateCodeMap() {
    return [
        'jammu and kashmir' => '01', 'jammu & kashmir' => '01',
        'himachal pradesh' => '02',
        'punjab' => '03',
        'chandigarh' => '04',
        'uttarakhand' => '05',
        'haryana' => '06',
        'delhi' => '07', 'new delhi' => '07', 'nct of delhi' => '07',
        'rajasthan' => '08',
        'uttar pradesh' => '09', 'up' => '09',
        'bihar' => '10',
        'sikkim' => '11',
        'arunachal pradesh' => '12',
        'nagaland' => '13',
        'manipur' => '14',
        'mizoram' => '15',
        'tripura' => '16',
        'meghalaya' => '17',
        'assam' => '18',
        'west bengal' => '19',
        'jharkhand' => '20',
        'odisha' => '21', 'orissa' => '21',
        'chhattisgarh' => '22',
        'madhya pradesh' => '23',
        'gujarat' => '24',
        'dadra and nagar haveli and daman and diu' => '26', 'daman and diu' => '26',
        'maharashtra' => '27',
        'karnataka' => '29',
        'goa' => '30',
        'lakshadweep' => '31',
        'kerala' => '32',
        'tamil nadu' => '33',
        'puducherry' => '34', 'pondicherry' => '34',
        'andaman and nicobar islands' => '35',
        'telangana' => '36',
        'andhra pradesh' => '37',
        'ladakh' => '38',
    ];
}

function resolveStateCode($stateName, $explicitCode = '') {
    if ($explicitCode !== '' && preg_match('/^[0-9]{2}$/', $explicitCode)) {
        return $explicitCode;
    }
    $key = strtolower(trim((string)$stateName));
    $map = getIndianStateCodeMap();
    return $map[$key] ?? '99';
}

function getEbookSettings() {
    $defaults = [
        'id' => 'ebook_settings_primary',
        'defaultGstRate' => 0,
        'defaultHsnSacCode' => '4901',
        'priceIncludesGst' => true,
        'taxClassificationNote' => 'Digital publications & e-books tax classification (e.g., HSN 4901 vs SAC 998431) must be validated by the company\'s tax professional before production.',
        'taxVerifiedByProfessional' => false,
        'taxVerifiedByName' => '',
        'taxVerifiedDate' => '',
        'invoicePrefix' => 'KM/EBK/2026-27',
        'creditNotePrefix' => 'CN/EBK/2026-27',
        'downloadLinkExpiryMinutes' => 30,
        'emailLinkExpiryHours' => 72,
        'maxDownloadsPerHour' => 20,
        'autoApproveVerifiedReviews' => true,
        'sendOrderConfirmationEmail' => true,
        'sendInvoiceEmail' => true,
        'sendRefundEmail' => true,
    ];
    $saved = readCollection('ebook_settings', true);
    return is_array($saved) ? array_merge($defaults, $saved) : $defaults;
}

function sanitizeBookForPublic($book) {
    if (!is_array($book)) return $book;
    $copy = $book;
    $hasPrivateFile = !empty($copy['privateFileMeta']['storedName']) || !empty($copy['privateFileMeta']['seedFileName']);
    $fileSize = $copy['privateFileMeta']['fileSize'] ?? 0;
    // CRITICAL SECURITY: Never expose private storage paths, internal filenames, or backup paths publicly
    unset($copy['privateFileMeta']);
    $copy['hasPrivateFile'] = $hasPrivateFile;
    $copy['fileSizeBytes'] = $fileSize;
    return $copy;
}

function ensurePrivatePdfAvailable($book) {
    global $PRIVATE_PDF_DIR, $BACKUP_PDF_DIR;
    $meta = $book['privateFileMeta'] ?? [];
    $storedName = $meta['storedName'] ?? ($meta['seedFileName'] ?? '');
    if ($storedName === '') return null;

    $cleanName = basename($storedName);
    $privatePath = $PRIVATE_PDF_DIR . '/' . $cleanName;
    if (file_exists($privatePath)) {
        return $privatePath;
    }

    // Attempt recovery from backup
    $backupName = basename($meta['backupName'] ?? ('backup_' . $cleanName));
    $backupPath = $BACKUP_PDF_DIR . '/' . $backupName;
    if (file_exists($backupPath)) {
        @copy($backupPath, $privatePath);
        return $privatePath;
    }

    // Attempt auto-provisioning from protected seed directory
    $seedName = basename($meta['seedFileName'] ?? $cleanName);
    $seedPath = __DIR__ . '/seeds/ebooks_files/' . $seedName;
    if (file_exists($seedPath)) {
        @copy($seedPath, $privatePath);
        @copy($seedPath, $backupPath);
        return $privatePath;
    }
    return null;
}

// ---------------------------------------------------------------------------
// 4. HMAC-SHA256 Expiring Download & Invoice Tokens
// ---------------------------------------------------------------------------

function base64UrlEncode($str) {
    return rtrim(strtr(base64_encode($str), '+/', '-_'), '=');
}

function base64UrlDecode($str) {
    $pad = strlen($str) % 4;
    if ($pad) $str .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($str, '-_', '+/'));
}

function createSignedToken($payloadArray, $ttlSeconds) {
    $payloadArray['exp'] = time() + max(60, (int)$ttlSeconds);
    $payloadArray['iat'] = time();
    $b64 = base64UrlEncode(json_encode($payloadArray));
    $sig = hash_hmac('sha256', $b64, getSigningSecret());
    return $b64 . '.' . $sig;
}

function verifySignedToken($token) {
    if (!$token || strpos($token, '.') === false) return null;
    list($b64, $sig) = explode('.', $token, 2);
    $expectedSig = hash_hmac('sha256', $b64, getSigningSecret());
    if (!hash_equals($expectedSig, $sig)) return null;
    $decoded = json_decode(base64UrlDecode($b64), true);
    if (!is_array($decoded)) return null;
    if (empty($decoded['exp']) || time() > (int)$decoded['exp']) {
        return ['expired' => true, 'data' => $decoded];
    }
    return ['expired' => false, 'data' => $decoded];
}

// ---------------------------------------------------------------------------
// 5. Indian Rupee Words & Pure PHP Binary PDF 1.4 GST Invoice / Credit Note
// ---------------------------------------------------------------------------

function numberToIndianWords($number) {
    $num = (float)$number;
    $rupees = (int)floor($num);
    $paise = (int)round(($num - $rupees) * 100);
    if ($rupees === 0 && $paise === 0) return 'Rupees Zero Only';

    $words1 = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
        'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    $words2 = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    $convertTwo = function($n) use ($words1, $words2) {
        if ($n < 20) return $words1[$n];
        return trim($words2[(int)floor($n / 10)] . ' ' . $words1[$n % 10]);
    };

    $convert = function($n) use (&$convert, $words1, $convertTwo) {
        if ($n === 0) return '';
        $parts = [];
        if ($n >= 10000000) {
            $parts[] = $convert((int)floor($n / 10000000)) . ' Crore';
            $n %= 10000000;
        }
        if ($n >= 100000) {
            $parts[] = $convert((int)floor($n / 100000)) . ' Lakh';
            $n %= 100000;
        }
        if ($n >= 1000) {
            $parts[] = $convert((int)floor($n / 1000)) . ' Thousand';
            $n %= 1000;
        }
        if ($n >= 100) {
            $parts[] = $words1[(int)floor($n / 100)] . ' Hundred';
            $n %= 100;
        }
        if ($n > 0) {
            $parts[] = $convertTwo($n);
        }
        return trim(implode(' ', $parts));
    };

    $res = 'Rupees ' . ($rupees > 0 ? $convert($rupees) : 'Zero');
    if ($paise > 0) {
        $res .= ' and ' . $convertTwo($paise) . ' Paise';
    }
    return $res . ' Only';
}

function pdfEsc($str) {
    $ascii = preg_replace('/[^\x20-\x7E]/', ' ', (string)$str);
    return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $ascii);
}

function pdfWrapLines($str, $maxChars = 60, $maxLines = 2) {
    $clean = trim(preg_replace('/\s+/', ' ', (string)$str));
    if ($clean === '') return [''];
    $words = explode(' ', $clean);
    $lines = [];
    $current = '';
    foreach ($words as $w) {
        if ($current === '') {
            $current = substr($w, 0, $maxChars);
        } elseif (strlen($current) + 1 + strlen($w) <= $maxChars) {
            $current .= ' ' . $w;
        } else {
            $lines[] = $current;
            $current = substr($w, 0, $maxChars);
            if (count($lines) >= $maxLines - 1) break;
        }
    }
    if ($current !== '' && count($lines) < $maxLines) {
        $lines[] = $current;
    }
    if (empty($lines)) $lines[] = '';
    return array_slice($lines, 0, $maxLines);
}

function generateGstInvoicePdf($invoice, $isCreditNote = false) {
    $company = $invoice['sellerDetails'] ?? getCompanyDetails();
    $cust = $invoice['customerDetails'] ?? [];
    $addr = $invoice['billingAddress'] ?? [];

    $docTitle = $isCreditNote ? 'GST CREDIT NOTE' : 'GST TAX INVOICE';
    $docNo = $isCreditNote ? ($invoice['creditNoteNumber'] ?? ('CN-' . $invoice['invoiceNumber'])) : $invoice['invoiceNumber'];
    $docDate = $isCreditNote
        ? date('d M Y', strtotime($invoice['creditedAt'] ?? 'now'))
        : date('d M Y', strtotime($invoice['invoiceDate'] ?? $invoice['createdAt'] ?? 'now'));

    $companyAddr = trim(($company['address_line_1'] ?? '') . ', ' . ($company['address_line_2'] ?? '') . ', ' . ($company['state'] ?? 'Uttar Pradesh') . ' - ' . ($company['pincode'] ?? '201306') . ', India', ', ');
    $custAddr = trim(($addr['street'] ?? '') . ', ' . ($addr['city'] ?? '') . ', ' . ($addr['state'] ?? '') . ' - ' . ($addr['pincode'] ?? ''), ', -');

    $lines = [];
    // 1. Brand Header Banner (#5B2C48) - Fixed non-overlapping left (x=48..390) & right (x=418..548)
    $lines[] = "0.357 0.173 0.282 rg";
    $lines[] = "36 730 523 76 re f";
    $lines[] = "1 1 1 rg";
    $lines[] = "BT /F2 14 Tf 48 786 Td (" . pdfEsc($company['legal_name'] ?? 'KOGNITI MINDS PRIVATE LIMITED') . ") Tj ET";
    $lines[] = "BT /F1 8 Tf 48 770 Td (" . pdfEsc("CIN: {$company['cin']}  |  PAN: {$company['pan']}  |  GSTIN: {$company['gstin']}") . ") Tj ET";
    $compAddrLines = pdfWrapLines("Reg. Office: " . $companyAddr, 62, 2);
    $lines[] = "BT /F1 8 Tf 48 756 Td (" . pdfEsc($compAddrLines[0]) . ") Tj ET";
    if (!empty($compAddrLines[1])) {
        $lines[] = "BT /F1 8 Tf 48 744 Td (" . pdfEsc($compAddrLines[1]) . ") Tj ET";
    }
    $lines[] = "BT /F2 11 Tf 420 786 Td (" . pdfEsc($isCreditNote ? 'CREDIT NOTE' : 'TAX INVOICE') . ") Tj ET";
    $lines[] = "BT /F1 8 Tf 420 770 Td (Digital E-Book Supply) Tj ET";
    $lines[] = "BT /F1 8 Tf 420 756 Td (Original for Recipient) Tj ET";

    // 2. Document Title Bar
    $lines[] = "0.95 0.96 0.98 rg";
    $lines[] = "36 700 523 22 re f";
    $lines[] = "0.357 0.173 0.282 rg";
    $lines[] = "BT /F2 10 Tf 48 707 Td (" . pdfEsc($docTitle) . ") Tj ET";

    // 3. Invoice Meta Box (vertical divider at x=304)
    $lines[] = "0.85 0.88 0.92 RG 0.8 w 36 628 523 64 re S";
    $lines[] = "0.85 0.88 0.92 RG 0.6 w 304 628 m 304 692 l S";
    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F2 8.5 Tf 46 675 Td (" . pdfEsc(($isCreditNote ? 'Credit Note No: ' : 'Invoice No: ') . substr((string)$docNo, 0, 32)) . ") Tj ET";
    $lines[] = "BT /F1 8.5 Tf 46 658 Td (" . pdfEsc(($isCreditNote ? 'Credit Note Date: ' : 'Invoice Date: ') . $docDate) . ") Tj ET";
    $lines[] = "BT /F1 8.5 Tf 46 641 Td (" . pdfEsc("Order ID: " . substr((string)($invoice['orderNumber'] ?? ''), 0, 34)) . ") Tj ET";

    $lines[] = "BT /F1 8.5 Tf 314 675 Td (" . pdfEsc("Supplier State: " . ($company['gst_state'] ?? 'Uttar Pradesh') . " (Code: " . ($company['gst_state_code'] ?? '09') . ")") . ") Tj ET";
    $lines[] = "BT /F1 8.5 Tf 314 658 Td (" . pdfEsc("Payment Ref: " . substr((string)($invoice['paymentId'] ?? 'Verified'), 0, 32)) . ") Tj ET";
    $lines[] = "BT /F1 8.5 Tf 314 641 Td (" . pdfEsc($isCreditNote ? ("Ref Invoice: " . substr((string)($invoice['invoiceNumber'] ?? ''), 0, 30)) : ("Support: " . substr((string)($company['support_email'] ?? 'support@kognitiminds.com'), 0, 34))) . ") Tj ET";

    // 4. Buyer / Recipient Box (height 98pt -> y=520..618, multi-line safe wrapping)
    $lines[] = "0.85 0.88 0.92 RG 0.8 w 36 520 523 98 re S";
    $lines[] = "0.357 0.173 0.282 rg";
    $lines[] = "BT /F2 8.5 Tf 46 602 Td (BILLED TO / RECIPIENT DETAILS) Tj ET";
    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F2 10 Tf 46 586 Td (" . pdfEsc(substr((string)($cust['name'] ?? 'Customer'), 0, 60)) . ") Tj ET";
    $buyerAddrLines = pdfWrapLines("Billing Address: " . $custAddr, 86, 2);
    $lines[] = "BT /F1 8.2 Tf 46 571 Td (" . pdfEsc($buyerAddrLines[0]) . ") Tj ET";
    if (!empty($buyerAddrLines[1])) {
        $lines[] = "BT /F1 8.2 Tf 46 559 Td (" . pdfEsc($buyerAddrLines[1]) . ") Tj ET";
    }
    $placeLine = "Place of Supply: " . ($addr['state'] ?? '') . " (Code: " . ($addr['stateCode'] ?? '09') . ")   |   GSTIN: " . (!empty($invoice['customerGstin']) ? $invoice['customerGstin'] : 'Unregistered (B2C)');
    $lines[] = "BT /F1 8.2 Tf 46 543 Td (" . pdfEsc(substr($placeLine, 0, 88)) . ") Tj ET";
    $contactLine = "Email: " . ($cust['email'] ?? '') . "   |   Mobile: " . ($cust['phone'] ?? '');
    $lines[] = "BT /F1 8.2 Tf 46 529 Td (" . pdfEsc(substr($contactLine, 0, 88)) . ") Tj ET";

    // 5. Table Header (Amounts in INR; wide non-overlapping columns)
    $lines[] = "0.043 0.137 0.282 rg";
    $lines[] = "36 486 523 24 re f";
    $lines[] = "1 1 1 rg";
    $lines[] = "BT /F2 8 Tf 42 495 Td (S.No) Tj ET";
    $lines[] = "BT /F2 8 Tf 68 495 Td (E-Book Title & Description) Tj ET";
    $lines[] = "BT /F2 8 Tf 264 495 Td (HSN/SAC) Tj ET";
    $lines[] = "BT /F2 8 Tf 318 495 Td (Qty) Tj ET";
    $lines[] = "BT /F2 8 Tf 348 495 Td (Taxable) Tj ET";
    $lines[] = "BT /F2 8 Tf 416 495 Td (GST%) Tj ET";
    $lines[] = "BT /F2 8 Tf 454 495 Td (Tax Amt) Tj ET";
    $lines[] = "BT /F2 8 Tf 506 495 Td (Total INR) Tj ET";

    // Items (36pt tall row with 2-line wrapped book title)
    $y = 466;
    $items = $invoice['items'] ?? [];
    foreach ($items as $idx => $it) {
        $rowBottom = $y - 24;
        $lines[] = "0.90 0.92 0.95 RG 0.5 w 36 {$rowBottom} 523 36 re S";
        $lines[] = "0.09 0.14 0.23 rg";
        $taxAmt = round((float)($it['cgst'] ?? 0) + (float)($it['sgst'] ?? 0) + (float)($it['igst'] ?? 0), 2);
        $titleLines = pdfWrapLines((string)($it['title'] ?? 'Digital E-Book (PDF)'), 36, 2);
        $lines[] = "BT /F1 8 Tf 46 {$y} Td (" . ($idx + 1) . ") Tj ET";
        $lines[] = "BT /F2 8 Tf 68 {$y} Td (" . pdfEsc($titleLines[0]) . ") Tj ET";
        if (!empty($titleLines[1])) {
            $lines[] = "BT /F2 8 Tf 68 " . ($y - 11) . " Td (" . pdfEsc($titleLines[1]) . ") Tj ET";
        }
        $lines[] = "BT /F1 8 Tf 264 {$y} Td (" . pdfEsc($it['hsnSacCode'] ?? '4901') . ") Tj ET";
        $lines[] = "BT /F1 8 Tf 322 {$y} Td (" . ((int)($it['quantity'] ?? 1)) . ") Tj ET";
        $lines[] = "BT /F1 8 Tf 348 {$y} Td (" . pdfEsc(number_format((float)($it['taxableValue'] ?? 0), 2)) . ") Tj ET";
        $lines[] = "BT /F1 8 Tf 418 {$y} Td (" . pdfEsc(($it['gstRate'] ?? 0) . "%") . ") Tj ET";
        $lines[] = "BT /F1 8 Tf 454 {$y} Td (" . pdfEsc(number_format($taxAmt, 2)) . ") Tj ET";
        $lines[] = "BT /F2 8 Tf 506 {$y} Td (" . pdfEsc(number_format((float)($it['total'] ?? 0), 2)) . ") Tj ET";
        $y -= 38;
    }

    // 6. Tax Summary Box (x=310..559) & Amount in Words (x=36..292)
    $sumY = min($y - 12, 412);
    $lines[] = "0.97 0.98 0.99 rg";
    $lines[] = "310 " . ($sumY - 108) . " 249 116 re f";
    $lines[] = "0.85 0.88 0.92 RG 0.8 w 310 " . ($sumY - 108) . " 249 116 re S";
    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F1 8.5 Tf 322 " . ($sumY - 12) . " Td (Taxable Value:) Tj ET";
    $lines[] = "BT /F1 8.5 Tf 466 " . ($sumY - 12) . " Td (" . pdfEsc("INR " . number_format((float)($invoice['taxableAmount'] ?? 0), 2)) . ") Tj ET";
    if (!empty($invoice['isInterState'])) {
        $lines[] = "BT /F1 8.5 Tf 322 " . ($sumY - 30) . " Td (IGST:) Tj ET";
        $lines[] = "BT /F1 8.5 Tf 466 " . ($sumY - 30) . " Td (" . pdfEsc("INR " . number_format((float)($invoice['igst'] ?? 0), 2)) . ") Tj ET";
    } else {
        $lines[] = "BT /F1 8.5 Tf 322 " . ($sumY - 30) . " Td (CGST:) Tj ET";
        $lines[] = "BT /F1 8.5 Tf 466 " . ($sumY - 30) . " Td (" . pdfEsc("INR " . number_format((float)($invoice['cgst'] ?? 0), 2)) . ") Tj ET";
        $lines[] = "BT /F1 8.5 Tf 322 " . ($sumY - 48) . " Td (SGST:) Tj ET";
        $lines[] = "BT /F1 8.5 Tf 466 " . ($sumY - 48) . " Td (" . pdfEsc("INR " . number_format((float)($invoice['sgst'] ?? 0), 2)) . ") Tj ET";
    }
    $lines[] = "BT /F1 8.5 Tf 322 " . ($sumY - 66) . " Td (Total GST:) Tj ET";
    $lines[] = "BT /F1 8.5 Tf 466 " . ($sumY - 66) . " Td (" . pdfEsc("INR " . number_format((float)($invoice['totalGst'] ?? 0), 2)) . ") Tj ET";

    $lines[] = "0.357 0.173 0.282 rg";
    $lines[] = "310 " . ($sumY - 108) . " 249 26 re f";
    $lines[] = "1 1 1 rg";
    $totalLabel = $isCreditNote ? 'Total Credited:' : 'Grand Total:';
    $grandAmt = $isCreditNote ? ($invoice['refundAmount'] ?? $invoice['grandTotal']) : $invoice['grandTotal'];
    $lines[] = "BT /F2 9.5 Tf 322 " . ($sumY - 98) . " Td (" . $totalLabel . ") Tj ET";
    $lines[] = "BT /F2 9.5 Tf 464 " . ($sumY - 98) . " Td (" . pdfEsc("INR " . number_format((float)$grandAmt, 2)) . ") Tj ET";

    // Amount in Words wrapped inside x=36..292
    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F2 8.5 Tf 36 " . ($sumY - 12) . " Td (Amount Chargeable in Words:) Tj ET";
    $wordsLines = pdfWrapLines(numberToIndianWords($grandAmt), 46, 3);
    $wordY = $sumY - 26;
    foreach ($wordsLines as $wl) {
        $lines[] = "BT /F1 8.2 Tf 36 {$wordY} Td (" . pdfEsc($wl) . ") Tj ET";
        $wordY -= 12;
    }
    if ($isCreditNote && !empty($invoice['refundReason'])) {
        $reasonLines = pdfWrapLines("Credit Reason: " . $invoice['refundReason'], 46, 2);
        $ry = min($wordY - 6, $sumY - 70);
        foreach ($reasonLines as $rl) {
            $lines[] = "BT /F1 8 Tf 36 {$ry} Td (" . pdfEsc($rl) . ") Tj ET";
            $ry -= 11;
        }
    } else {
        $lines[] = "BT /F1 8 Tf 36 " . ($sumY - 74) . " Td (Supply Mode: Instant Digital PDF Delivery) Tj ET";
    }

    // 7. Bottom Declaration (x=36..350) & Signatory Block (x=378..559) - Completely non-overlapping
    $lines[] = "0.85 0.88 0.92 RG 0.8 w 36 144 m 559 144 l S";
    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F2 8.2 Tf 36 128 Td (Declaration:) Tj ET";
    $lines[] = "0.40 0.45 0.53 rg";
    $lines[] = "BT /F1 7.8 Tf 36 115 Td (Certified that the particulars given above are true and) Tj ET";
    $lines[] = "BT /F1 7.8 Tf 36 104 Td (correct under applicable Indian GST laws & rules.) Tj ET";

    $lines[] = "0.09 0.14 0.23 rg";
    $lines[] = "BT /F2 8.5 Tf 378 128 Td (For KOGNITI MINDS PRIVATE LIMITED) Tj ET";
    $lines[] = "0.55 0.60 0.68 RG 0.7 w 378 96 m 550 96 l S";
    $lines[] = "BT /F1 7.8 Tf 378 84 Td (Authorized Signatory (Computer Generated)) Tj ET";

    $lines[] = "0.85 0.88 0.92 RG 0.6 w 36 60 m 559 60 l S";
    $lines[] = "0.45 0.50 0.58 rg";
    $lines[] = "BT /F1 7.5 Tf 36 44 Td (" . pdfEsc("Contact: " . ($company['support_email'] ?? 'support@kognitiminds.com') . "  |  Tel: " . ($company['support_phone'] ?? '+91 99991 44474') . "  |  " . ($company['website'] ?? 'www.kognitiminds.com')) . ") Tj ET";

    $streamContent = implode("\n", $lines);
    $objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [5 0 R] /Count 1 >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>",
        "<< /Length " . strlen($streamContent) . " >>\nstream\n" . $streamContent . "\nendstream"
    ];

    $pdf = "%PDF-1.4\n";
    $offsets = [0];
    foreach ($objs as $i => $objBody) {
        $offsets[] = strlen($pdf);
        $pdf .= ($i + 1) . " 0 obj\n" . $objBody . "\nendobj\n";
    }
    $xref = strlen($pdf);
    $pdf .= "xref\n0 " . (count($objs) + 1) . "\n0000000000 65535 f \n";
    for ($i = 1; $i <= count($objs); $i++) {
        $pdf .= sprintf("%010d 00000 n \n", $offsets[$i]);
    }
    $pdf .= "trailer\n<< /Size " . (count($objs) + 1) . " /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
    return $pdf;
}

// ---------------------------------------------------------------------------
// 6. Transactional Email Dispatch via Resend
// ---------------------------------------------------------------------------

function sendTransactionalEmail($toEmail, $subject, $html, $attachments = []) {
    $apiKey = resolveEnvKey('RESEND_API_KEY');
    if ($apiKey === '') {
        return ['sent' => false, 'reason' => 'RESEND_API_KEY not configured'];
    }
    $rawFrom = resolveEnvKey('EMAIL_FROM') ?: 'Kogniti Minds Digital Press <security@kognitiminds.com>';
    $from = (strpos($rawFrom, 'resend.dev') === false && strpos($rawFrom, 'example.com') === false)
        ? $rawFrom
        : 'Kogniti Minds Digital Press <security@kognitiminds.com>';

    $payload = [
        'from' => $from,
        'to' => [$toEmail],
        'subject' => $subject,
        'html' => $html,
    ];
    if (!empty($attachments)) {
        $payload['attachments'] = $attachments;
    }

    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        'Authorization: Bearer ' . $apiKey,
        'Content-Type: application/json',
    ]);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);

    if ($resp !== false && $code >= 200 && $code < 300) {
        return ['sent' => true];
    }
    return ['sent' => false, 'reason' => $err ?: ("HTTP $code: $resp")];
}

function getBaseSiteUrl() {
    $host = $_SERVER['HTTP_HOST'] ?? 'www.kognitiminds.com';
    $isLocal = (strpos($host, 'localhost') !== false || strpos($host, '127.0.0.1') !== false);
    $proto = $isLocal ? 'http' : 'https';
    return $proto . '://' . $host;
}

// ---------------------------------------------------------------------------
// 7. Atomic Order Finalization (Idempotent across Verify & Webhook)
// ---------------------------------------------------------------------------

function finalizePaidEbookOrder($orderId, $paymentData) {
    global $INVOICE_PDF_DIR;
    return withLock('ebook_finalize', function() use ($orderId, $paymentData, $INVOICE_PDF_DIR) {
        $orders = readCollection('ebook_orders', false);
        $targetIdx = -1;
        foreach ($orders as $idx => $o) {
            if (($o['id'] ?? '') === $orderId || ($o['orderNumber'] ?? '') === $orderId || (!empty($paymentData['razorpayOrderId']) && ($o['razorpayOrderId'] ?? '') === $paymentData['razorpayOrderId'])) {
                $targetIdx = $idx;
                break;
            }
        }
        if ($targetIdx === -1) {
            return ['success' => false, 'error' => 'Order not found'];
        }

        $order = $orders[$targetIdx];
        $invoices = readCollection('ebook_invoices', false);

        // IDEMPOTENCY GUARD: If already paid and invoiced, return existing state immediately!
        if (($order['paymentStatus'] ?? '') === 'paid' && !empty($order['invoiceId'])) {
            $existingInvoice = null;
            foreach ($invoices as $inv) {
                if (($inv['id'] ?? '') === $order['invoiceId']) {
                    $existingInvoice = $inv;
                    break;
                }
            }
            return [
                'success' => true,
                'alreadyProcessed' => true,
                'order' => $order,
                'invoice' => $existingInvoice,
            ];
        }

        // Duplicate webhook event check
        $webhookEventId = $paymentData['webhookEventId'] ?? '';
        if ($webhookEventId !== '') {
            $processedEvents = $order['processedWebhookEvents'] ?? [];
            if (in_array($webhookEventId, $processedEvents, true)) {
                return ['success' => true, 'alreadyProcessed' => true, 'order' => $order];
            }
        }

        $settings = getEbookSettings();
        $company = getCompanyDetails();
        $nowIso = gmdate('c');

        // Sequential Unique GST Invoice Number
        $counters = readCollection('ebook_counters', true);
        $nextSeq = (int)($counters['invoiceSeq'] ?? 0) + 1;
        $counters['invoiceSeq'] = $nextSeq;
        $counters['updatedAt'] = $nowIso;
        writeCollection('ebook_counters', $counters, true);

        $prefix = trim($settings['invoicePrefix'] ?? 'KM/EBK/2026-27');
        $invoiceNumber = $prefix . '/' . str_pad((string)$nextSeq, 4, '0', STR_PAD_LEFT);
        $invoiceId = 'ebk_inv_' . time() . '_' . $nextSeq;

        $orderItems = readCollection('ebook_order_items', false);
        $itemsForOrder = array_values(array_filter($orderItems, function($it) use ($order) {
            return ($it['orderId'] ?? '') === ($order['id'] ?? '');
        }));

        $invoiceRecord = [
            'id' => $invoiceId,
            'invoiceNumber' => $invoiceNumber,
            'invoiceDate' => $nowIso,
            'orderId' => $order['id'],
            'orderNumber' => $order['orderNumber'],
            'paymentId' => $paymentData['paymentId'] ?? '',
            'razorpayOrderId' => $paymentData['razorpayOrderId'] ?? ($order['razorpayOrderId'] ?? ''),
            'sellerDetails' => $company,
            'customerDetails' => [
                'name' => $order['customerName'],
                'email' => $order['customerEmail'],
                'phone' => $order['customerPhone'],
            ],
            'billingAddress' => $order['billingAddress'],
            'customerGstin' => $order['customerGstin'] ?? '',
            'items' => $itemsForOrder,
            'subtotal' => $order['subtotal'],
            'taxableAmount' => $order['taxableAmount'],
            'cgst' => $order['cgst'],
            'sgst' => $order['sgst'],
            'igst' => $order['igst'],
            'totalGst' => $order['gstAmount'],
            'isInterState' => $order['isInterState'],
            'grandTotal' => $order['grandTotal'],
            'status' => 'issued',
            'createdAt' => $nowIso,
        ];

        array_unshift($invoices, $invoiceRecord);
        writeCollection('ebook_invoices', $invoices, false);

        // Generate & cache binary PDF invoice
        $pdfBinary = generateGstInvoicePdf($invoiceRecord, false);
        @file_put_contents($INVOICE_PDF_DIR . '/' . $invoiceId . '.pdf', $pdfBinary, LOCK_EX);

        // Update order atomically
        $order['paymentStatus'] = 'paid';
        $order['orderStatus'] = 'completed';
        $order['razorpayPaymentId'] = $paymentData['paymentId'] ?? ($order['razorpayPaymentId'] ?? '');
        $order['paymentMethod'] = $paymentData['method'] ?? 'Razorpay';
        $order['webhookVerified'] = !empty($paymentData['fromWebhook']) || !empty($paymentData['apiVerified']);
        $order['invoiceId'] = $invoiceId;
        $order['invoiceNumber'] = $invoiceNumber;
        $order['paidAt'] = $nowIso;
        $order['updatedAt'] = $nowIso;
        if ($webhookEventId !== '') {
            $order['processedWebhookEvents'] = array_values(array_unique(array_merge($order['processedWebhookEvents'] ?? [], [$webhookEventId])));
        }
        $orders[$targetIdx] = $order;
        writeCollection('ebook_orders', $orders, false);

        // Grant Download Permissions & Increment Book Download/Sales Counters
        $permissions = readCollection('ebook_download_permissions', false);
        $books = readCollection('ebooks', false);
        $emailTtl = ((int)($settings['emailLinkExpiryHours'] ?? 72)) * 3600;
        $baseSite = getBaseSiteUrl();
        $downloadLinksHtml = '';

        foreach ($itemsForOrder as $it) {
            $permId = 'perm_' . $order['id'] . '_' . $it['ebookId'];
            $exists = false;
            foreach ($permissions as $p) {
                if (($p['id'] ?? '') === $permId) {
                    $exists = true;
                    break;
                }
            }
            if (!$exists) {
                array_unshift($permissions, [
                    'id' => $permId,
                    'userId' => $order['customerId'] ?? '',
                    'customerEmail' => strtolower($order['customerEmail']),
                    'orderId' => $order['id'],
                    'orderNumber' => $order['orderNumber'],
                    'invoiceId' => $invoiceId,
                    'invoiceNumber' => $invoiceNumber,
                    'ebookId' => $it['ebookId'],
                    'ebookTitle' => $it['title'],
                    'status' => 'active',
                    'downloadCount' => 0,
                    'grantedAt' => $nowIso,
                ]);
            }

            $dlToken = createSignedToken([
                'type' => 'ebook_download',
                'ebookId' => $it['ebookId'],
                'orderId' => $order['id'],
                'email' => strtolower($order['customerEmail']),
            ], $emailTtl);
            $dlUrl = $baseSite . '/api/ebooks.php?action=download&token=' . urlencode($dlToken);
            $downloadLinksHtml .= "<li style='margin-bottom:8px;'><strong>" . htmlspecialchars($it['title']) . "</strong> — <a href='{$dlUrl}' style='color:#5B2C48;font-weight:700;'>Download Secure PDF</a> (expires in " . ($settings['emailLinkExpiryHours'] ?? 72) . "h; always accessible in My Library)</li>";
        }
        writeCollection('ebook_download_permissions', $permissions, false);

        // Send Transactional Email (Order Confirmation + Payment Receipt + GST Invoice PDF + Download Link)
        $invToken = createSignedToken([
            'type' => 'invoice_pdf',
            'invoiceId' => $invoiceId,
            'email' => strtolower($order['customerEmail']),
        ], $emailTtl);
        $invUrl = $baseSite . '/api/ebooks.php?action=invoice-pdf&invoiceId=' . urlencode($invoiceId) . '&token=' . urlencode($invToken);
        $libraryUrl = $baseSite . '/my-library';

        $emailRes = ['sent' => false];
        if (!empty($settings['sendOrderConfirmationEmail']) || !empty($settings['sendInvoiceEmail'])) {
            $attachments = [[
                'filename' => str_replace('/', '-', $invoiceNumber) . '.pdf',
                'content' => base64_encode($pdfBinary),
            ]];
            $attachedEbookNames = [];
            $totalAttachBytes = strlen($pdfBinary);
            $maxCombinedBytes = 22 * 1024 * 1024; // Safe under Resend 40MB base64 payload ceiling
            $allBooksMap = [];
            foreach (readCollection('ebooks', false) as $bkRow) {
                $allBooksMap[$bkRow['id'] ?? ''] = $bkRow;
            }
            foreach ($itemsForOrder as $it) {
                $bk = $allBooksMap[$it['ebookId'] ?? ''] ?? null;
                if (!$bk) continue;
                $ebookPdfPath = ensurePrivatePdfAvailable($bk);
                if ($ebookPdfPath && file_exists($ebookPdfPath)) {
                    $sz = @filesize($ebookPdfPath);
                    if ($sz && ($totalAttachBytes + $sz) <= $maxCombinedBytes) {
                        $rawEbookPdf = @file_get_contents($ebookPdfPath);
                        if ($rawEbookPdf !== false) {
                            $safeEbookName = preg_replace('/[^a-zA-Z0-9._-]/', '-', ($bk['slug'] ?? $bk['id'] ?? 'ebook')) . '.pdf';
                            $attachments[] = [
                                'filename' => $safeEbookName,
                                'content' => base64_encode($rawEbookPdf),
                            ];
                            $attachedEbookNames[] = $safeEbookName;
                            $totalAttachBytes += $sz;
                        }
                    }
                }
            }

            $attachmentNote = !empty($attachedEbookNames)
                ? 'Your <strong>E-Book PDF</strong> (' . htmlspecialchars(implode(', ', $attachedEbookNames)) . ') and official <strong>GST Tax Invoice PDF</strong> are attached directly to this email. You can also re-download anytime from <strong>My Account &rarr; My Library</strong>.'
                : 'Your official GST Tax Invoice PDF is attached to this email. Download your E-Book PDF from the secure link above or anytime from <strong>My Account &rarr; My Library</strong>.';

            $emailHtml = "
            <div style='font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;'>
              <div style='background:#5B2C48;color:#FFFFFF;padding:24px 28px;'>
                <div style='font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#FDE68A;font-weight:700;'>KOGNITI MINDS DIGITAL PUBLICATIONS</div>
                <h1 style='margin:6px 0 0;font-size:20px;color:#FFFFFF;'>Order & Payment Confirmed — Your E-Book Is Ready</h1>
              </div>
              <div style='padding:26px 28px;color:#1E293B;font-size:14px;line-height:1.6;'>
                <p>Dear <strong>" . htmlspecialchars($order['customerName']) . "</strong>,</p>
                <p>Thank you for your purchase from <strong>{$company['legal_name']}</strong>. Your payment has been verified and your digital publication is unlocked in <strong>My Library</strong>.</p>
                <div style='background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:14px 16px;margin:16px 0;font-size:13px;'>
                  <div><strong>Order ID:</strong> {$order['orderNumber']}</div>
                  <div><strong>GST Tax Invoice No:</strong> {$invoiceNumber}</div>
                  <div><strong>Payment Reference:</strong> " . htmlspecialchars($order['razorpayPaymentId']) . "</div>
                  <div><strong>Total Paid (incl. GST):</strong> INR " . number_format((float)$order['grandTotal'], 2) . "</div>
                </div>
                <h3 style='color:#5B2C48;margin:18px 0 8px;font-size:15px;'>Your E-Book PDF &amp; Secure Download Link</h3>
                <ul style='padding-left:18px;'>{$downloadLinksHtml}</ul>
                <div style='margin:22px 0;display:flex;gap:12px;flex-wrap:wrap;'>
                  <a href='{$libraryUrl}' style='display:inline-block;background:#5B2C48;color:#FFFFFF;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:700;font-size:13px;'>Open My Library</a>
                  <a href='{$invUrl}' style='display:inline-block;background:#0B2348;color:#FFFFFF;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:700;font-size:13px;margin-left:8px;'>Download GST Tax Invoice (PDF)</a>
                </div>
                <p style='font-size:12px;color:#64748B;margin-top:20px;'>{$attachmentNote}</p>
              </div>
              <div style='background:#F8FAFC;border-top:1px solid #E2E8F0;padding:16px 28px;font-size:11px;color:#64748B;'>
                <strong>{$company['legal_name']}</strong> | CIN: {$company['cin']} | PAN: {$company['pan']} | GSTIN: {$company['gstin']}<br>
                Registered Office: {$company['address_line_1']}, {$company['address_line_2']}, {$company['state']} - {$company['pincode']}, India<br>
                Support: {$company['support_email']} | {$company['support_phone']}
              </div>
            </div>";

            $emailRes = sendTransactionalEmail(
                $order['customerEmail'],
                "[Kogniti Minds] Your E-Book PDF & GST Invoice {$invoiceNumber} (Order {$order['orderNumber']})",
                $emailHtml,
                $attachments
            );
        }

        // Record email delivery status
        $orders[$targetIdx]['emailSent'] = !empty($emailRes['sent']);
        $orders[$targetIdx]['emailSentAt'] = !empty($emailRes['sent']) ? $nowIso : null;
        writeCollection('ebook_orders', $orders, false);

        // Dispatch Admin Sale Alert (Email + Automated WhatsApp) for E-Book Purchase
        $alertLibPath = __DIR__ . '/order-alert-lib.php';
        if (file_exists($alertLibPath)) {
            require_once $alertLibPath;
            $itemParts = [];
            foreach ($itemsForOrder as $it) {
                $itemParts[] = (($it['quantity'] ?? 1) . 'x ' . ($it['title'] ?? 'E-Book'));
            }
            $custCity = trim((string)($order['billingAddress']['city'] ?? '')) . (!empty($order['billingAddress']['state']) ? ', ' . $order['billingAddress']['state'] : '');
            dispatchOrderSaleAlerts([
                'orderId' => $order['id'],
                'orderNumber' => $order['orderNumber'],
                'orderType' => 'ebook',
                'customerName' => $order['customerName'] ?? 'Customer',
                'customerEmail' => $order['customerEmail'] ?? '',
                'customerPhone' => $order['customerPhone'] ?? '',
                'totalAmount' => (float)($order['grandTotal'] ?? 0),
                'itemsSummary' => implode(', ', $itemParts) ?: 'Digital E-Book PDF',
                'paymentId' => $order['razorpayPaymentId'] ?? '',
                'invoiceNumber' => $invoiceNumber,
                'shippingCity' => $custCity,
            ], false);
        }

        return [
            'success' => true,
            'alreadyProcessed' => false,
            'order' => $orders[$targetIdx],
            'invoice' => $invoiceRecord,
            'emailSent' => !empty($emailRes['sent']),
        ];
    });
}

// ---------------------------------------------------------------------------
// 8. Razorpay API Verification Helper
// ---------------------------------------------------------------------------

function verifyRazorpayPaymentOnServer($paymentId, $expectedAmountPaise) {
    $keyId = resolveEnvKey('RAZORPAY_KEY_ID');
    $keySecret = resolveEnvKey('RAZORPAY_KEY_SECRET');
    if ($keyId === '' || $keySecret === '') {
        return ['verified' => false, 'error' => 'Razorpay server credentials not configured'];
    }

    $ch = curl_init('https://api.razorpay.com/v1/payments/' . urlencode($paymentId));
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $resp = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($resp === false || $code < 200 || $code >= 300) {
        return ['verified' => false, 'error' => 'Unable to verify payment with Razorpay API'];
    }
    $data = json_decode($resp, true);
    if (!is_array($data) || empty($data['id'])) {
        return ['verified' => false, 'error' => 'Invalid Razorpay payment response'];
    }

    // If authorized, attempt server capture
    if (($data['status'] ?? '') === 'authorized') {
        $capCh = curl_init('https://api.razorpay.com/v1/payments/' . urlencode($paymentId) . '/capture');
        curl_setopt($capCh, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($capCh, CURLOPT_POST, true);
        curl_setopt($capCh, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
        curl_setopt($capCh, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        curl_setopt($capCh, CURLOPT_POSTFIELDS, json_encode(['amount' => (int)$expectedAmountPaise, 'currency' => 'INR']));
        curl_setopt($capCh, CURLOPT_TIMEOUT, 15);
        $capResp = curl_exec($capCh);
        $capCode = curl_getinfo($capCh, CURLINFO_HTTP_CODE);
        curl_close($capCh);
        if ($capResp !== false && $capCode >= 200 && $capCode < 300) {
            $data = json_decode($capResp, true) ?: $data;
        }
    }

    if (($data['status'] ?? '') !== 'captured') {
        return ['verified' => false, 'status' => $data['status'] ?? 'unknown', 'error' => 'Payment is not captured'];
    }
    if ((int)($data['amount'] ?? 0) !== (int)$expectedAmountPaise) {
        return ['verified' => false, 'error' => 'Payment amount mismatch'];
    }
    return ['verified' => true, 'payment' => $data];
}

// ---------------------------------------------------------------------------
// 9. Action Routing
// ---------------------------------------------------------------------------

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody, true);
if (!is_array($body)) $body = [];

// A. PUBLIC CATALOG
if ($method === 'GET' && $action === 'catalog') {
    $books = readCollection('ebooks', false);
    $categories = readCollection('ebook_categories', false);
    $reviews = readCollection('ebook_reviews', false);
    $settings = getEbookSettings();

    $publishedBooks = array_values(array_map('sanitizeBookForPublic', array_filter($books, function($b) {
        return !isset($b['isPublished']) || $b['isPublished'] === true;
    })));

    $approvedReviews = array_values(array_filter($reviews, function($r) {
        return ($r['status'] ?? '') === 'approved';
    }));

    jsonResponse([
        'success' => true,
        'books' => $publishedBooks,
        'categories' => $categories,
        'reviews' => $approvedReviews,
        'settings' => [
            'defaultGstRate' => $settings['defaultGstRate'],
            'defaultHsnSacCode' => $settings['defaultHsnSacCode'],
            'priceIncludesGst' => $settings['priceIncludesGst'],
            'taxVerifiedByProfessional' => $settings['taxVerifiedByProfessional'],
        ],
    ]);
}

// B. SINGLE BOOK DETAILS
if ($method === 'GET' && $action === 'book') {
    $idOrSlug = trim((string)($_GET['id'] ?? $_GET['slug'] ?? $_GET['idOrSlug'] ?? ''));
    $books = readCollection('ebooks', false);
    $found = null;
    foreach ($books as $b) {
        if (($b['id'] ?? '') === $idOrSlug || ($b['slug'] ?? '') === $idOrSlug) {
            if (!isset($b['isPublished']) || $b['isPublished'] === true || isAdminAuthorized()) {
                $found = sanitizeBookForPublic($b);
            }
            break;
        }
    }
    if (!$found) {
        jsonResponse(['success' => false, 'error' => 'E-Book not found'], 404);
    }
    $reviews = array_values(array_filter(readCollection('ebook_reviews', false), function($r) use ($found) {
        return ($r['ebookId'] ?? '') === $found['id'] && ($r['status'] ?? '') === 'approved';
    }));
    jsonResponse(['success' => true, 'book' => $found, 'reviews' => $reviews]);
}

// C. PUBLIC SAMPLE PREVIEW STREAM
if ($method === 'GET' && $action === 'preview') {
    $id = trim((string)($_GET['id'] ?? ''));
    $books = readCollection('ebooks', false);
    $found = null;
    foreach ($books as $b) {
        if (($b['id'] ?? '') === $id || ($b['slug'] ?? '') === $id) {
            $found = $b;
            break;
        }
    }
    if (!$found || empty($found['samplePreviewUrl'])) {
        jsonResponse(['success' => false, 'error' => 'Sample preview not available'], 404);
    }
    $rel = ltrim(parse_url($found['samplePreviewUrl'], PHP_URL_PATH) ?: '', '/');
    $candidates = [
        dirname(__DIR__) . '/' . $rel,
        dirname(__DIR__, 2) . '/public/' . $rel,
        dirname(__DIR__, 2) . '/' . $rel,
    ];
    foreach ($candidates as $fp) {
        if (file_exists($fp) && is_file($fp)) {
            header('Content-Type: application/pdf');
            header('Content-Disposition: inline; filename="' . basename($fp) . '"');
            header('Content-Length: ' . filesize($fp));
            readfile($fp);
            exit;
        }
    }
    header('Location: ' . $found['samplePreviewUrl']);
    exit;
}

// D. CREATE CHECKOUT ORDER (SERVER-SIDE PRICE & GST CALCULATION + RAZORPAY ORDER)
if ($method === 'POST' && $action === 'create-order') {
    $ebookId = trim((string)($body['ebookId'] ?? ''));
    $customerName = trim((string)($body['customerName'] ?? ''));
    $customerEmail = strtolower(trim((string)($body['customerEmail'] ?? '')));
    $customerPhone = trim((string)($body['customerPhone'] ?? ''));
    $customerId = trim((string)($body['customerId'] ?? ''));
    $billingAddress = $body['billingAddress'] ?? [];
    $customerGstin = strtoupper(trim((string)($body['customerGstin'] ?? '')));

    if (!$ebookId || !$customerName || !filter_var($customerEmail, FILTER_VALIDATE_EMAIL) || !$customerPhone) {
        jsonResponse(['success' => false, 'error' => 'Name, valid email address, and mobile number are required.'], 400);
    }
    if ($customerId === '') {
        jsonResponse(['success' => false, 'error' => 'Account login is compulsory before purchasing an E-Book. Please sign in or create an account.'], 401);
    }
    if ($customerGstin !== '' && !preg_match('/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/', $customerGstin)) {
        jsonResponse(['success' => false, 'error' => 'Invalid GSTIN format. Expected 15-character GSTIN.'], 400);
    }

    $books = readCollection('ebooks', false);
    $book = null;
    foreach ($books as $b) {
        if (($b['id'] ?? '') === $ebookId && (!isset($b['isPublished']) || $b['isPublished'] === true)) {
            $book = $b;
            break;
        }
    }
    if (!$book) {
        jsonResponse(['success' => false, 'error' => 'Selected E-Book is unavailable.'], 404);
    }

    $settings = getEbookSettings();
    $company = getCompanyDetails();

    // AUTHORITATIVE SERVER-SIDE PRICING & GST CALCULATION
    $sellingPrice = round((float)($book['sellingPrice'] ?? $book['mrp'] ?? 0), 2);
    if ($sellingPrice <= 0) {
        jsonResponse(['success' => false, 'error' => 'Invalid book pricing configuration.'], 400);
    }
    $gstRate = isset($book['gstRate']) ? (float)$book['gstRate'] : (float)($settings['defaultGstRate'] ?? 0);
    $hsnSacCode = !empty($book['hsnSacCode']) ? (string)$book['hsnSacCode'] : (string)($settings['defaultHsnSacCode'] ?? '4901');
    $priceIncludesGst = isset($book['priceIncludesGst']) ? (bool)$book['priceIncludesGst'] : (bool)($settings['priceIncludesGst'] ?? true);

    if ($priceIncludesGst) {
        $grandTotal = $sellingPrice;
        $taxableAmount = $gstRate > 0 ? round($sellingPrice / (1 + ($gstRate / 100)), 2) : $sellingPrice;
        $gstAmount = round($grandTotal - $taxableAmount, 2);
    } else {
        $taxableAmount = $sellingPrice;
        $gstAmount = $gstRate > 0 ? round($taxableAmount * ($gstRate / 100), 2) : 0;
        $grandTotal = round($taxableAmount + $gstAmount, 2);
    }

    $buyerState = trim((string)($billingAddress['state'] ?? 'Uttar Pradesh'));
    $buyerStateCode = resolveStateCode($buyerState, (string)($billingAddress['stateCode'] ?? ''));
    $sellerStateCode = (string)($company['gst_state_code'] ?? '09');
    $isInterState = ($buyerStateCode !== $sellerStateCode);

    $cgst = $isInterState ? 0 : round($gstAmount / 2, 2);
    $sgst = $isInterState ? 0 : round($gstAmount - $cgst, 2);
    $igst = $isInterState ? $gstAmount : 0;

    $orderId = 'ebk_ord_' . time() . '_' . bin2hex(random_bytes(3));
    $orderNumber = 'KM-EBK-' . date('Y') . '-' . random_int(10000, 99999);
    $amountPaise = (int)round($grandTotal * 100);

    // Create Razorpay Order on Server
    $keyId = resolveEnvKey('RAZORPAY_KEY_ID');
    $keySecret = resolveEnvKey('RAZORPAY_KEY_SECRET');
    $razorpayOrderId = '';
    $rzpErrorMsg = '';

    if ($keyId === '' || $keySecret === '') {
        jsonResponse([
            'success' => false,
            'error' => 'Razorpay API secret is not configured on the live server yet. Admin: go to /admin > Razorpay Gateway > Verify & Save Server Secret (or add RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET in Hostinger .env).',
        ], 500);
    }

    $ch = curl_init('https://api.razorpay.com/v1/orders');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
        'amount' => $amountPaise,
        'currency' => 'INR',
        'receipt' => substr($orderNumber, 0, 40),
        'notes' => [
            'orderId' => $orderId,
            'orderNumber' => $orderNumber,
            'ebookId' => $book['id'],
            'customerEmail' => $customerEmail,
            'productType' => 'digital_ebook',
        ],
    ]));
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    $rzpResp = curl_exec($ch);
    $rzpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $rzpCurlErr = curl_error($ch);
    curl_close($ch);

    if ($rzpResp !== false && $rzpCode >= 200 && $rzpCode < 300) {
        $rzpData = json_decode($rzpResp, true);
        $razorpayOrderId = $rzpData['id'] ?? '';
    } else {
        $errData = json_decode((string)$rzpResp, true) ?: [];
        $rzpErrorMsg = $errData['error']['description'] ?? ($rzpCurlErr ?: ('HTTP ' . $rzpCode));
    }

    if ($razorpayOrderId === '') {
        jsonResponse([
            'success' => false,
            'error' => 'Unable to initialize Razorpay order: ' . ($rzpErrorMsg ?: 'Unknown gateway error.'),
        ], 502);
    }

    $nowIso = gmdate('c');
    $newOrder = [
        'id' => $orderId,
        'orderNumber' => $orderNumber,
        'customerId' => $customerId,
        'customerName' => $customerName,
        'customerEmail' => $customerEmail,
        'customerPhone' => $customerPhone,
        'billingAddress' => [
            'street' => trim((string)($billingAddress['street'] ?? '')),
            'city' => trim((string)($billingAddress['city'] ?? '')),
            'state' => $buyerState,
            'stateCode' => $buyerStateCode,
            'pincode' => trim((string)($billingAddress['pincode'] ?? '')),
        ],
        'customerGstin' => $customerGstin,
        'paymentGateway' => 'razorpay',
        'razorpayOrderId' => $razorpayOrderId,
        'razorpayPaymentId' => '',
        'paymentStatus' => 'pending',
        'orderStatus' => 'pending',
        'subtotal' => $sellingPrice,
        'taxableAmount' => $taxableAmount,
        'gstRate' => $gstRate,
        'gstAmount' => $gstAmount,
        'cgst' => $cgst,
        'sgst' => $sgst,
        'igst' => $igst,
        'isInterState' => $isInterState,
        'grandTotal' => $grandTotal,
        'webhookVerified' => false,
        'processedWebhookEvents' => [],
        'createdAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];

    $newItem = [
        'id' => 'ebk_item_' . time() . '_' . bin2hex(random_bytes(2)),
        'orderId' => $orderId,
        'orderNumber' => $orderNumber,
        'ebookId' => $book['id'],
        'title' => $book['title'],
        'author' => $book['author'],
        'hsnSacCode' => $hsnSacCode,
        'quantity' => 1,
        'unitPrice' => $sellingPrice,
        'taxableValue' => $taxableAmount,
        'gstRate' => $gstRate,
        'cgst' => $cgst,
        'sgst' => $sgst,
        'igst' => $igst,
        'total' => $grandTotal,
    ];

    withLock('ebook_orders_write', function() use ($newOrder, $newItem) {
        $orders = readCollection('ebook_orders', false);
        array_unshift($orders, $newOrder);
        writeCollection('ebook_orders', $orders, false);

        $items = readCollection('ebook_order_items', false);
        array_unshift($items, $newItem);
        writeCollection('ebook_order_items', $items, false);
    });

    jsonResponse([
        'success' => true,
        'order' => $newOrder,
        'item' => $newItem,
        'razorpayOrderId' => $razorpayOrderId,
        'amountPaise' => $amountPaise,
        'currency' => 'INR',
        'keyId' => $keyId,
    ]);
}

// E. SERVER-SIDE PAYMENT VERIFICATION (HMAC + RAZORPAY API CHECK)
if ($method === 'POST' && $action === 'verify-payment') {
    $orderId = trim((string)($body['orderId'] ?? ''));
    $rzpOrderId = trim((string)($body['razorpay_order_id'] ?? ''));
    $rzpPaymentId = trim((string)($body['razorpay_payment_id'] ?? ''));
    $rzpSignature = trim((string)($body['razorpay_signature'] ?? ''));

    if (!$orderId || !$rzpOrderId || !$rzpPaymentId || !$rzpSignature) {
        jsonResponse(['success' => false, 'error' => 'Missing required Razorpay verification fields.'], 400);
    }

    $orders = readCollection('ebook_orders', false);
    $order = null;
    foreach ($orders as $o) {
        if (($o['id'] ?? '') === $orderId && ($o['razorpayOrderId'] ?? '') === $rzpOrderId) {
            $order = $o;
            break;
        }
    }
    if (!$order) {
        jsonResponse(['success' => false, 'error' => 'Order mismatch or not found.'], 404);
    }

    $keySecret = resolveEnvKey('RAZORPAY_KEY_SECRET');
    if ($keySecret === '') {
        jsonResponse(['success' => false, 'error' => 'Server payment secret missing.'], 500);
    }

    // 1. Cryptographic HMAC-SHA256 verification
    $expectedSig = hash_hmac('sha256', $rzpOrderId . '|' . $rzpPaymentId, $keySecret);
    if (!hash_equals($expectedSig, $rzpSignature)) {
        jsonResponse(['success' => false, 'error' => 'Cryptographic signature verification failed.'], 400);
    }

    // 2. Authoritative Razorpay Server API verification (never trust frontend response alone)
    $expectedPaise = (int)round(((float)$order['grandTotal']) * 100);
    $apiCheck = verifyRazorpayPaymentOnServer($rzpPaymentId, $expectedPaise);
    if (empty($apiCheck['verified'])) {
        jsonResponse([
            'success' => false,
            'error' => $apiCheck['error'] ?? 'Payment not yet captured by gateway.',
        ], 402);
    }

    $final = finalizePaidEbookOrder($order['id'], [
        'paymentId' => $rzpPaymentId,
        'razorpayOrderId' => $rzpOrderId,
        'method' => $apiCheck['payment']['method'] ?? 'Razorpay',
        'apiVerified' => true,
    ]);

    if (empty($final['success'])) {
        jsonResponse(['success' => false, 'error' => $final['error'] ?? 'Failed to finalize order'], 500);
    }

    // Generate short-lived tokens for immediate display
    $settings = getEbookSettings();
    $ttl = ((int)($settings['downloadLinkExpiryMinutes'] ?? 30)) * 60;
    $invToken = createSignedToken([
        'type' => 'invoice_pdf',
        'invoiceId' => $final['invoice']['id'],
        'email' => strtolower($final['order']['customerEmail']),
    ], $ttl);

    jsonResponse([
        'success' => true,
        'verified' => true,
        'order' => $final['order'],
        'invoice' => $final['invoice'],
        'invoicePdfUrl' => '/api/ebooks.php?action=invoice-pdf&invoiceId=' . urlencode($final['invoice']['id']) . '&token=' . urlencode($invToken),
        'emailSent' => $final['emailSent'] ?? false,
    ]);
}

// F. RAZORPAY WEBHOOK LISTENER (SERVER-TO-SERVER VERIFICATION & IDEMPOTENCY)
if ($method === 'POST' && $action === 'webhook') {
    $webhookSecret = resolveEnvKey('RAZORPAY_WEBHOOK_SECRET');
    $signature = $_SERVER['HTTP_X_RAZORPAY_SIGNATURE'] ?? '';

    if ($webhookSecret !== '') {
        if (!$signature) {
            jsonResponse(['success' => false, 'error' => 'Missing X-Razorpay-Signature'], 400);
        }
        $expected = hash_hmac('sha256', $rawBody, $webhookSecret);
        if (!hash_equals($expected, $signature)) {
            jsonResponse(['success' => false, 'error' => 'Invalid webhook signature'], 400);
        }
    }

    $event = $body['event'] ?? '';
    $eventId = $_SERVER['HTTP_X_RAZORPAY_EVENT_ID'] ?? ($body['event_id'] ?? ('evt_' . md5($rawBody)));
    $paymentEntity = $body['payload']['payment']['entity'] ?? [];
    $orderEntity = $body['payload']['order']['entity'] ?? [];

    $rzpOrderId = $paymentEntity['order_id'] ?? ($orderEntity['id'] ?? '');
    $rzpPaymentId = $paymentEntity['id'] ?? '';

    if ($event === 'payment.captured' || $event === 'order.paid') {
        $orders = readCollection('ebook_orders', false);
        $matchedOrder = null;
        foreach ($orders as $o) {
            if (!empty($rzpOrderId) && ($o['razorpayOrderId'] ?? '') === $rzpOrderId) {
                $matchedOrder = $o;
                break;
            }
        }
        if ($matchedOrder) {
            // Double-verify via Razorpay API if webhook secret wasn't set
            if ($webhookSecret === '' && $rzpPaymentId !== '') {
                $expectedPaise = (int)round(((float)$matchedOrder['grandTotal']) * 100);
                $apiCheck = verifyRazorpayPaymentOnServer($rzpPaymentId, $expectedPaise);
                if (empty($apiCheck['verified'])) {
                    jsonResponse(['status' => 'ignored', 'reason' => 'API verification failed'], 400);
                }
            }
            $res = finalizePaidEbookOrder($matchedOrder['id'], [
                'paymentId' => $rzpPaymentId,
                'razorpayOrderId' => $rzpOrderId,
                'method' => $paymentEntity['method'] ?? 'Razorpay',
                'fromWebhook' => true,
                'webhookEventId' => $eventId,
            ]);
            jsonResponse(['status' => 'ok', 'finalized' => $res['success'] ?? false, 'alreadyProcessed' => $res['alreadyProcessed'] ?? false]);
        }
        jsonResponse(['status' => 'ok', 'note' => 'No matching e-book order']);
    }

    if ($event === 'payment.failed') {
        withLock('ebook_orders_write', function() use ($rzpOrderId, $rzpPaymentId) {
            $orders = readCollection('ebook_orders', false);
            foreach ($orders as $idx => $o) {
                if (($o['razorpayOrderId'] ?? '') === $rzpOrderId && ($o['paymentStatus'] ?? '') === 'pending') {
                    $orders[$idx]['paymentStatus'] = 'failed';
                    $orders[$idx]['orderStatus'] = 'failed';
                    $orders[$idx]['razorpayPaymentId'] = $rzpPaymentId;
                    $orders[$idx]['updatedAt'] = gmdate('c');
                    writeCollection('ebook_orders', $orders, false);
                    break;
                }
            }
        });
        jsonResponse(['status' => 'ok', 'handled' => 'payment.failed']);
    }

    jsonResponse(['status' => 'ok', 'event' => $event]);
}

// G. ORDER STATUS CHECK
if ($method === 'GET' && $action === 'order-status') {
    $orderId = trim((string)($_GET['orderId'] ?? ''));
    $orders = readCollection('ebook_orders', false);
    foreach ($orders as $o) {
        if (($o['id'] ?? '') === $orderId || ($o['orderNumber'] ?? '') === $orderId) {
            $invoices = readCollection('ebook_invoices', false);
            $inv = null;
            foreach ($invoices as $i) {
                if (($i['id'] ?? '') === ($o['invoiceId'] ?? '')) {
                    $inv = $i;
                    break;
                }
            }
            jsonResponse(['success' => true, 'order' => $o, 'invoice' => $inv]);
        }
    }
    jsonResponse(['success' => false, 'error' => 'Order not found'], 404);
}

// H. CUSTOMER MY LIBRARY (AUTHENTICATED / EMAIL-SCOPED PURCHASED BOOKS & INVOICES)
if ($method === 'GET' && $action === 'my-library') {
    $email = strtolower(trim((string)($_GET['email'] ?? '')));
    $userId = trim((string)($_GET['userId'] ?? ''));
    if ($email === '' && $userId === '') {
        jsonResponse(['success' => false, 'error' => 'Customer authentication required'], 401);
    }

    $orders = readCollection('ebook_orders', false);
    $permissions = readCollection('ebook_download_permissions', false);
    $invoices = readCollection('ebook_invoices', false);
    $books = readCollection('ebooks', false);
    $settings = getEbookSettings();
    $ttl = ((int)($settings['downloadLinkExpiryMinutes'] ?? 30)) * 60;

    $bookMap = [];
    foreach ($books as $b) {
        $bookMap[$b['id']] = sanitizeBookForPublic($b);
    }
    $invoiceMap = [];
    foreach ($invoices as $inv) {
        $invoiceMap[$inv['id']] = $inv;
    }

    $myOrders = array_values(array_filter($orders, function($o) use ($email, $userId) {
        $oEmail = strtolower((string)($o['customerEmail'] ?? ''));
        $oUid = (string)($o['customerId'] ?? '');
        return ($email !== '' && $oEmail === $email) || ($userId !== '' && $oUid !== '' && $oUid === $userId);
    }));

    $orderMap = [];
    foreach ($myOrders as $mo) {
        $orderMap[$mo['id']] = $mo;
    }

    $libraryItems = [];
    foreach ($permissions as $perm) {
        $pEmail = strtolower((string)($perm['customerEmail'] ?? ''));
        $pUid = (string)($perm['userId'] ?? '');
        $belongsToUser = ($email !== '' && $pEmail === $email) || ($userId !== '' && $pUid !== '' && $pUid === $userId);
        if (!$belongsToUser) continue;

        $ord = $orderMap[$perm['orderId']] ?? null;
        if (!$ord || ($ord['paymentStatus'] ?? '') !== 'paid' || ($perm['status'] ?? '') !== 'active') {
            continue;
        }
        $book = $bookMap[$perm['ebookId']] ?? null;
        if (!$book) continue;

        $dlToken = createSignedToken([
            'type' => 'ebook_download',
            'ebookId' => $book['id'],
            'orderId' => $ord['id'],
            'email' => $pEmail,
        ], $ttl);

        $libraryItems[] = [
            'permissionId' => $perm['id'],
            'ebook' => $book,
            'orderId' => $ord['id'],
            'orderNumber' => $ord['orderNumber'],
            'invoiceId' => $perm['invoiceId'] ?? ($ord['invoiceId'] ?? ''),
            'invoiceNumber' => $perm['invoiceNumber'] ?? ($ord['invoiceNumber'] ?? ''),
            'purchasedAt' => $ord['paidAt'] ?? $ord['createdAt'],
            'downloadCount' => (int)($perm['downloadCount'] ?? 0),
            'lastDownloadedAt' => $perm['lastDownloadedAt'] ?? null,
            'downloadUrl' => '/api/ebooks.php?action=download&token=' . urlencode($dlToken),
            'readUrl' => '/api/ebooks.php?action=download&mode=read&token=' . urlencode($dlToken),
        ];
    }

    $myOrdersEnriched = array_map(function($o) use ($invoiceMap, $ttl) {
        $invId = $o['invoiceId'] ?? '';
        $inv = $invId ? ($invoiceMap[$invId] ?? null) : null;
        $invUrl = null;
        $cnUrl = null;
        if ($inv && ($o['paymentStatus'] ?? '') !== 'pending' && ($o['paymentStatus'] ?? '') !== 'failed') {
            $invToken = createSignedToken([
                'type' => 'invoice_pdf',
                'invoiceId' => $inv['id'],
                'email' => strtolower((string)$o['customerEmail']),
            ], $ttl);
            $invUrl = '/api/ebooks.php?action=invoice-pdf&invoiceId=' . urlencode($inv['id']) . '&token=' . urlencode($invToken);
            if (!empty($inv['creditNoteNumber'])) {
                $cnUrl = $invUrl . '&type=credit_note';
            }
        }
        return [
            'order' => $o,
            'invoice' => $inv,
            'invoicePdfUrl' => $invUrl,
            'creditNotePdfUrl' => $cnUrl,
        ];
    }, $myOrders);

    jsonResponse([
        'success' => true,
        'library' => $libraryItems,
        'orders' => $myOrdersEnriched,
    ]);
}

// I. SECURE E-BOOK PDF DOWNLOAD (EXPIRING TOKEN + PURCHASE VERIFICATION + RATE LIMIT + LOGGING)
if ($method === 'GET' && $action === 'download') {
    $token = trim((string)($_GET['token'] ?? ''));
    $verified = verifySignedToken($token);
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $ua = substr($_SERVER['HTTP_USER_AGENT'] ?? 'unknown', 0, 180);

    $logAttempt = function($status, $reason, $ebookId = '', $orderId = '', $email = '') use ($ip, $ua) {
        withLock('ebook_logs', function() use ($status, $reason, $ebookId, $orderId, $email, $ip, $ua) {
            $logs = readCollection('ebook_download_logs', false);
            array_unshift($logs, [
                'id' => 'dlog_' . time() . '_' . bin2hex(random_bytes(2)),
                'ebookId' => $ebookId,
                'orderId' => $orderId,
                'customerEmail' => $email,
                'ipAddress' => $ip,
                'userAgent' => $ua,
                'action' => $status,
                'reason' => $reason,
                'timestamp' => gmdate('c'),
            ]);
            if (count($logs) > 1000) $logs = array_slice($logs, 0, 1000);
            writeCollection('ebook_download_logs', $logs, false);
        });
    };

    if (!$verified) {
        $logAttempt('download_denied', 'Invalid or tampered token');
        jsonResponse(['success' => false, 'error' => 'Unauthorized: Invalid download link.'], 403);
    }
    if (!empty($verified['expired'])) {
        $d = $verified['data'] ?? [];
        $logAttempt('download_denied', 'Token expired', $d['ebookId'] ?? '', $d['orderId'] ?? '', $d['email'] ?? '');
        jsonResponse(['success' => false, 'error' => 'Download link has expired. Please generate a fresh link from My Library.'], 403);
    }

    $data = $verified['data'];
    if (($data['type'] ?? '') !== 'ebook_download') {
        $logAttempt('download_denied', 'Invalid token scope');
        jsonResponse(['success' => false, 'error' => 'Invalid download token scope.'], 403);
    }

    $ebookId = (string)($data['ebookId'] ?? '');
    $orderId = (string)($data['orderId'] ?? '');
    $email = strtolower((string)($data['email'] ?? ''));

    // Rate Limiting per IP + Email
    $settings = getEbookSettings();
    $maxPerHour = max(5, (int)($settings['maxDownloadsPerHour'] ?? 20));
    $rateFile = sys_get_temp_dir() . '/km_ebk_dl_' . md5($ip . '_' . $email) . '.json';
    $now = time();
    $rateData = file_exists($rateFile) ? json_decode(@file_get_contents($rateFile), true) : ['count' => 0, 'windowStart' => $now];
    if (!is_array($rateData) || ($now - ($rateData['windowStart'] ?? 0)) > 3600) {
        $rateData = ['count' => 1, 'windowStart' => $now];
    } else {
        $rateData['count'] = (int)($rateData['count'] ?? 0) + 1;
    }
    @file_put_contents($rateFile, json_encode($rateData), LOCK_EX);
    if ($rateData['count'] > $maxPerHour) {
        $logAttempt('download_denied', 'Rate limit exceeded', $ebookId, $orderId, $email);
        jsonResponse(['success' => false, 'error' => 'Download rate limit exceeded. Please try again later.'], 429);
    }

    // Verify paid order & active permission on server
    $orders = readCollection('ebook_orders', false);
    $paidOrder = null;
    foreach ($orders as $o) {
        if (($o['id'] ?? '') === $orderId && strtolower((string)($o['customerEmail'] ?? '')) === $email && ($o['paymentStatus'] ?? '') === 'paid') {
            $paidOrder = $o;
            break;
        }
    }
    if (!$paidOrder) {
        $logAttempt('download_denied', 'Order unpaid, refunded, or not found', $ebookId, $orderId, $email);
        jsonResponse(['success' => false, 'error' => 'Forbidden: Verified paid purchase required to download this E-Book.'], 403);
    }

    $permissions = readCollection('ebook_download_permissions', false);
    $permIdx = -1;
    foreach ($permissions as $idx => $p) {
        if (($p['orderId'] ?? '') === $orderId && ($p['ebookId'] ?? '') === $ebookId && ($p['status'] ?? '') === 'active') {
            $permIdx = $idx;
            break;
        }
    }
    if ($permIdx === -1) {
        $logAttempt('download_denied', 'Download permission revoked or missing', $ebookId, $orderId, $email);
        jsonResponse(['success' => false, 'error' => 'Forbidden: Download access is revoked or unavailable.'], 403);
    }

    $books = readCollection('ebooks', false);
    $bookIdx = -1;
    foreach ($books as $idx => $b) {
        if (($b['id'] ?? '') === $ebookId) {
            $bookIdx = $idx;
            break;
        }
    }
    if ($bookIdx === -1) {
        jsonResponse(['success' => false, 'error' => 'E-Book record missing'], 404);
    }

    $filePath = ensurePrivatePdfAvailable($books[$bookIdx]);
    if (!$filePath || !file_exists($filePath)) {
        $logAttempt('download_denied', 'Private PDF file missing on server', $ebookId, $orderId, $email);
        jsonResponse(['success' => false, 'error' => 'Digital file temporarily unavailable. Please contact support.'], 500);
    }

    $mode = strtolower(trim((string)($_GET['mode'] ?? $_GET['disposition'] ?? 'download')));
    $isInlineRead = ($mode === 'read' || $mode === 'inline');

    if ($isInlineRead) {
        $logAttempt('read_online', 'Authorized inline E-Book reader view', $ebookId, $orderId, $email);
    } else {
        // Increment counts & log explicit download
        withLock('ebook_dl_counts', function() use ($permIdx, $bookIdx, $ebookId, $orderId) {
            $perms = readCollection('ebook_download_permissions', false);
            if (isset($perms[$permIdx])) {
                $perms[$permIdx]['downloadCount'] = (int)($perms[$permIdx]['downloadCount'] ?? 0) + 1;
                $perms[$permIdx]['lastDownloadedAt'] = gmdate('c');
                writeCollection('ebook_download_permissions', $perms, false);
            }
            $bks = readCollection('ebooks', false);
            if (isset($bks[$bookIdx])) {
                $bks[$bookIdx]['totalDownloads'] = (int)($bks[$bookIdx]['totalDownloads'] ?? 0) + 1;
                writeCollection('ebooks', $bks, false);
            }
        });
        $logAttempt('download_success', 'Authorized PDF stream delivered', $ebookId, $orderId, $email);
    }

    $safeFileName = preg_replace('/[^a-zA-Z0-9._-]/', '-', ($books[$bookIdx]['slug'] ?? $ebookId)) . '.pdf';
    $disposition = $isInlineRead ? 'inline' : 'attachment';
    header('Content-Type: application/pdf');
    header('Content-Disposition: ' . $disposition . '; filename="' . $safeFileName . '"');
    header('Content-Length: ' . filesize($filePath));
    header('Cache-Control: no-store, no-cache, must-revalidate');
    readfile($filePath);
    exit;
}

// J. DOWNLOAD OFFICIAL PDF GST TAX INVOICE / CREDIT NOTE
if ($method === 'GET' && $action === 'invoice-pdf') {
    $invoiceId = trim((string)($_GET['invoiceId'] ?? ''));
    $token = trim((string)($_GET['token'] ?? ''));
    $type = trim((string)($_GET['type'] ?? 'invoice'));
    $isCreditNote = ($type === 'credit_note');

    $authorized = isAdminAuthorized();
    $tokenEmail = '';
    if (!$authorized && $token !== '') {
        $v = verifySignedToken($token);
        if ($v && empty($v['expired']) && ($v['data']['type'] ?? '') === 'invoice_pdf' && ($v['data']['invoiceId'] ?? '') === $invoiceId) {
            $authorized = true;
            $tokenEmail = strtolower((string)($v['data']['email'] ?? ''));
        }
    }
    if (!$authorized) {
        jsonResponse(['success' => false, 'error' => 'Unauthorized to access GST Invoice PDF.'], 403);
    }

    $invoices = readCollection('ebook_invoices', false);
    $invoice = null;
    foreach ($invoices as $inv) {
        if (($inv['id'] ?? '') === $invoiceId || ($inv['invoiceNumber'] ?? '') === $invoiceId) {
            $invoice = $inv;
            break;
        }
    }
    if (!$invoice) {
        jsonResponse(['success' => false, 'error' => 'Invoice not found.'], 404);
    }
    if ($tokenEmail !== '' && strtolower((string)($invoice['customerDetails']['email'] ?? '')) !== $tokenEmail) {
        jsonResponse(['success' => false, 'error' => 'Invoice ownership mismatch.'], 403);
    }

    $pdf = generateGstInvoicePdf($invoice, $isCreditNote);
    $docNo = $isCreditNote ? ($invoice['creditNoteNumber'] ?? $invoice['invoiceNumber']) : $invoice['invoiceNumber'];
    $safeName = str_replace(['/', ' '], '-', $docNo) . '.pdf';

    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . $safeName . '"');
    header('Content-Length: ' . strlen($pdf));
    echo $pdf;
    exit;
}

// K. SUBMIT CUSTOMER REVIEW
if ($method === 'POST' && $action === 'submit-review') {
    $ebookId = trim((string)($body['ebookId'] ?? ''));
    $customerName = trim((string)($body['customerName'] ?? ''));
    $customerEmail = strtolower(trim((string)($body['customerEmail'] ?? '')));
    $userId = trim((string)($body['userId'] ?? ''));
    $rating = max(1, min(5, (int)($body['rating'] ?? 5)));
    $title = trim((string)($body['title'] ?? ''));
    $comment = trim((string)($body['comment'] ?? ''));

    if (!$ebookId || !$customerName || !$comment) {
        jsonResponse(['success' => false, 'error' => 'Book ID, name, and review comment are required.'], 400);
    }

    $books = readCollection('ebooks', false);
    $bookIdx = -1;
    foreach ($books as $idx => $b) {
        if (($b['id'] ?? '') === $ebookId) {
            $bookIdx = $idx;
            break;
        }
    }
    if ($bookIdx === -1) {
        jsonResponse(['success' => false, 'error' => 'E-Book not found.'], 404);
    }

    // Check verified purchase
    $orders = readCollection('ebook_orders', false);
    $items = readCollection('ebook_order_items', false);
    $isVerified = false;
    if ($customerEmail !== '') {
        foreach ($orders as $o) {
            if (strtolower((string)($o['customerEmail'] ?? '')) === $customerEmail && ($o['paymentStatus'] ?? '') === 'paid') {
                foreach ($items as $it) {
                    if (($it['orderId'] ?? '') === $o['id'] && ($it['ebookId'] ?? '') === $ebookId) {
                        $isVerified = true;
                        break 2;
                    }
                }
            }
        }
    }

    $settings = getEbookSettings();
    $status = ($isVerified && !empty($settings['autoApproveVerifiedReviews'])) ? 'approved' : 'pending';

    $review = [
        'id' => 'ebk_rev_' . time() . '_' . bin2hex(random_bytes(2)),
        'ebookId' => $ebookId,
        'ebookTitle' => $books[$bookIdx]['title'],
        'userId' => $userId,
        'customerName' => $customerName,
        'customerEmail' => $customerEmail,
        'rating' => $rating,
        'title' => $title ?: 'Reader Review',
        'comment' => $comment,
        'isVerifiedPurchase' => $isVerified,
        'status' => $status,
        'createdAt' => gmdate('c'),
    ];

    withLock('ebook_reviews_write', function() use ($review, $ebookId, $bookIdx) {
        $reviews = readCollection('ebook_reviews', false);
        array_unshift($reviews, $review);
        writeCollection('ebook_reviews', $reviews, false);

        // Recalculate book rating if approved
        $approved = array_values(array_filter($reviews, function($r) use ($ebookId) {
            return ($r['ebookId'] ?? '') === $ebookId && ($r['status'] ?? '') === 'approved';
        }));
        $books = readCollection('ebooks', false);
        if (isset($books[$bookIdx])) {
            if (count($approved) > 0) {
                $vals = array_map(function($r) { return max(1.0, min(5.0, (float)($r['rating'] ?? 5))); }, $approved);
                $rawAvg = array_sum($vals) / count($vals);
                $rounded = round($rawAvg, 1);
                $hasBad = count(array_filter($vals, function($v) { return $v < 4.0; })) > 0;
                if ($hasBad && $rawAvg < 5.0 && $rounded >= 5.0) $rounded = 4.9;
                $books[$bookIdx]['rating'] = max(4.0, min(5.0, $rounded));
                $books[$bookIdx]['reviewCount'] = count($approved);
            }
            writeCollection('ebooks', $books, false);
        }
    });

    jsonResponse(['success' => true, 'review' => $review, 'status' => $status]);
}

// ---------------------------------------------------------------------------
// 10. ADMIN ENDPOINTS (STRICTLY AUTHORIZED)
// ---------------------------------------------------------------------------

$adminActions = [
    'admin-overview', 'admin-save-book', 'admin-delete-book', 'admin-upload-file',
    'admin-restore-backup', 'admin-save-category', 'admin-delete-category',
    'admin-save-settings', 'admin-refund-order', 'admin-moderate-review'
];

if (in_array($action, $adminActions, true) && !isAdminAuthorized()) {
    jsonResponse(['success' => false, 'error' => 'Unauthorized: Administrator authorization required.'], 401);
}

// ADMIN OVERVIEW + ANALYTICS
if ($method === 'GET' && $action === 'admin-overview') {
    global $PRIVATE_PDF_DIR, $BACKUP_PDF_DIR;
    $books = readCollection('ebooks', false);
    $categories = readCollection('ebook_categories', false);
    $orders = readCollection('ebook_orders', false);
    $items = readCollection('ebook_order_items', false);
    $invoices = readCollection('ebook_invoices', false);
    $permissions = readCollection('ebook_download_permissions', false);
    $logs = readCollection('ebook_download_logs', false);
    $reviews = readCollection('ebook_reviews', false);
    $settings = getEbookSettings();

    // Check private file & backup integrity per book
    $booksWithHealth = array_map(function($b) use ($PRIVATE_PDF_DIR, $BACKUP_PDF_DIR) {
        $meta = $b['privateFileMeta'] ?? [];
        $stored = basename((string)($meta['storedName'] ?? ($meta['seedFileName'] ?? '')));
        $backup = basename((string)($meta['backupName'] ?? ($stored ? 'backup_' . $stored : '')));
        $privExists = $stored !== '' && file_exists($PRIVATE_PDF_DIR . '/' . $stored);
        $seedExists = !empty($meta['seedFileName']) && file_exists(__DIR__ . '/seeds/ebooks_files/' . basename($meta['seedFileName']));
        $bkpExists = $backup !== '' && file_exists($BACKUP_PDF_DIR . '/' . $backup);
        $b['storageHealth'] = [
            'hasPrivatePdf' => $privExists || $seedExists,
            'hasBackup' => $bkpExists || $seedExists,
            'fileSize' => $meta['fileSize'] ?? 0,
            'sha256' => $meta['sha256'] ?? '',
            'originalName' => $meta['originalName'] ?? '',
        ];
        return $b;
    }, $books);

    // Compute Analytics
    $totalSoldCount = 0;
    $paidOrdersCount = 0;
    $grossSales = 0.0;
    $gstCollected = 0.0;
    $refundedTotal = 0.0;
    $bookSalesMap = [];
    $monthlyMap = [];

    foreach ($orders as $o) {
        $pStatus = $o['paymentStatus'] ?? '';
        if ($pStatus === 'paid' || $pStatus === 'refunded') {
            $paidOrdersCount++;
            $grossSales += (float)($o['grandTotal'] ?? 0);
            $gstCollected += (float)($o['gstAmount'] ?? 0);
            if ($pStatus === 'refunded') {
                $refundedTotal += (float)($o['refundAmount'] ?? $o['grandTotal'] ?? 0);
            }
            $monthKey = substr((string)($o['paidAt'] ?? $o['createdAt'] ?? gmdate('c')), 0, 7);
            if (!isset($monthlyMap[$monthKey])) {
                $monthlyMap[$monthKey] = ['month' => $monthKey, 'orders' => 0, 'grossSales' => 0, 'gstCollected' => 0, 'netRevenue' => 0];
            }
            $monthlyMap[$monthKey]['orders'] += 1;
            $monthlyMap[$monthKey]['grossSales'] += (float)($o['grandTotal'] ?? 0);
            $monthlyMap[$monthKey]['gstCollected'] += (float)($o['gstAmount'] ?? 0);
            $netOrd = ($pStatus === 'refunded') ? 0 : ((float)($o['taxableAmount'] ?? 0));
            $monthlyMap[$monthKey]['netRevenue'] += $netOrd;

            if ($pStatus === 'paid') {
                foreach ($items as $it) {
                    if (($it['orderId'] ?? '') === $o['id']) {
                        $qty = (int)($it['quantity'] ?? 1);
                        $totalSoldCount += $qty;
                        $bid = $it['ebookId'];
                        if (!isset($bookSalesMap[$bid])) {
                            $bookSalesMap[$bid] = ['ebookId' => $bid, 'title' => $it['title'], 'unitsSold' => 0, 'revenue' => 0];
                        }
                        $bookSalesMap[$bid]['unitsSold'] += $qty;
                        $bookSalesMap[$bid]['revenue'] += (float)($it['total'] ?? 0);
                    }
                }
            }
        }
    }

    $bestsellers = array_values($bookSalesMap);
    usort($bestsellers, function($a, $b) { return $b['unitsSold'] <=> $a['unitsSold']; });
    krsort($monthlyMap);

    jsonResponse([
        'success' => true,
        'books' => $booksWithHealth,
        'categories' => $categories,
        'orders' => $orders,
        'orderItems' => $items,
        'invoices' => $invoices,
        'permissions' => $permissions,
        'downloadLogs' => $logs,
        'reviews' => $reviews,
        'settings' => $settings,
        'analytics' => [
            'totalBooksSold' => $totalSoldCount,
            'totalOrders' => count($orders),
            'paidOrders' => $paidOrdersCount,
            'grossSales' => round($grossSales, 2),
            'gstCollected' => round($gstCollected, 2),
            'refundedAmount' => round($refundedTotal, 2),
            'netRevenue' => round(max(0, $grossSales - $gstCollected - $refundedTotal), 2),
            'bestsellingBooks' => array_slice($bestsellers, 0, 10),
            'monthlySales' => array_values($monthlyMap),
        ],
    ]);
}

// ADMIN SAVE BOOK
if ($method === 'POST' && $action === 'admin-save-book') {
    if (empty($body['title'])) {
        jsonResponse(['success' => false, 'error' => 'Book title is required.'], 400);
    }
    $savedBook = null;
    withLock('ebooks_write', function() use ($body, &$savedBook) {
        $books = readCollection('ebooks', false);
        $id = $body['id'] ?? ('ebk_' . time() . '_' . bin2hex(random_bytes(2)));
        $foundIdx = -1;
        foreach ($books as $idx => $b) {
            if (($b['id'] ?? '') === $id) {
                $foundIdx = $idx;
                break;
            }
        }
        $nowIso = gmdate('c');
        $slug = !empty($body['slug']) ? $body['slug'] : strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $body['title']), '-'));
        if ($foundIdx >= 0) {
            $existing = $books[$foundIdx];
            // Preserve existing privateFileMeta unless explicitly updated via upload
            $merged = array_merge($existing, $body, [
                'id' => $id,
                'slug' => $slug,
                'publisher' => 'KOGNITI MINDS PRIVATE LIMITED',
                'fileFormat' => 'PDF',
                'privateFileMeta' => $body['privateFileMeta'] ?? ($existing['privateFileMeta'] ?? null),
                'updatedAt' => $nowIso,
            ]);
            $books[$foundIdx] = $merged;
            $savedBook = $merged;
        } else {
            $newBook = array_merge($body, [
                'id' => $id,
                'slug' => $slug,
                'publisher' => 'KOGNITI MINDS PRIVATE LIMITED',
                'fileFormat' => 'PDF',
                'rating' => $body['rating'] ?? 5.0,
                'reviewCount' => $body['reviewCount'] ?? 0,
                'totalDownloads' => 0,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ]);
            array_unshift($books, $newBook);
            $savedBook = $newBook;
        }
        writeCollection('ebooks', $books, false);
    });
    jsonResponse(['success' => true, 'book' => $savedBook]);
}

// ADMIN DELETE BOOK
if ($method === 'POST' && $action === 'admin-delete-book') {
    $id = trim((string)($body['id'] ?? ''));
    withLock('ebooks_write', function() use ($id) {
        $books = array_values(array_filter(readCollection('ebooks', false), function($b) use ($id) {
            return ($b['id'] ?? '') !== $id;
        }));
        writeCollection('ebooks', $books, false);
    });
    jsonResponse(['success' => true, 'deletedId' => $id]);
}

// ADMIN UPLOAD FILE (PRIVATE PDF + BACKUP, COVER IMAGE, OR SAMPLE PREVIEW PDF)
if ($method === 'POST' && $action === 'admin-upload-file') {
    $uploadType = trim((string)($_POST['uploadType'] ?? ($body['uploadType'] ?? 'private_pdf'))); // private_pdf | cover | preview_pdf
    $ebookId = trim((string)($_POST['ebookId'] ?? ($body['ebookId'] ?? '')));
    $originalName = 'file.pdf';
    $binary = null;

    if (isset($_FILES['file']) && $_FILES['file']['error'] === UPLOAD_ERR_OK) {
        $originalName = basename($_FILES['file']['name']);
        $binary = @file_get_contents($_FILES['file']['tmp_name']);
    } elseif (!empty($body['base64']) || !empty($body['fileData'])) {
        $rawStr = $body['base64'] ?? $body['fileData'];
        $originalName = basename($body['fileName'] ?? 'ebook-file.pdf');
        if (preg_match('/^data:([^;]+);base64,(.*)$/s', $rawStr, $m)) {
            $binary = base64_decode($m[2]);
        } else {
            $binary = base64_decode($rawStr);
        }
    }

    if (!$binary || strlen($binary) === 0) {
        jsonResponse(['success' => false, 'error' => 'No valid file uploaded.'], 400);
    }
    if (strlen($binary) > 50 * 1024 * 1024) {
        jsonResponse(['success' => false, 'error' => 'File size exceeds 50 MB limit.'], 400);
    }

    if ($uploadType === 'private_pdf') {
        $finfo = function_exists('finfo_open') ? finfo_open(FILEINFO_MIME_TYPE) : null;
        $mime = $finfo ? finfo_buffer($finfo, $binary) : 'application/pdf';
        if ($finfo) finfo_close($finfo);
        if (strpos((string)$mime, 'pdf') === false && substr($binary, 0, 4) !== '%PDF') {
            jsonResponse(['success' => false, 'error' => 'Only valid PDF files are permitted for E-Book uploads.'], 400);
        }

        $safeStored = 'ebk_' . ($ebookId ?: 'new') . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.pdf';
        $backupName = 'backup_' . $safeStored;
        file_put_contents($PRIVATE_PDF_DIR . '/' . $safeStored, $binary, LOCK_EX);
        file_put_contents($BACKUP_PDF_DIR . '/' . $backupName, $binary, LOCK_EX);
        $sha256 = hash('sha256', $binary);

        $meta = [
            'fileId' => 'file_' . time(),
            'storedName' => $safeStored,
            'backupName' => $backupName,
            'originalName' => $originalName,
            'fileSize' => strlen($binary),
            'sha256' => $sha256,
            'uploadedAt' => gmdate('c'),
        ];

        if ($ebookId !== '') {
            withLock('ebooks_write', function() use ($ebookId, $meta) {
                $books = readCollection('ebooks', false);
                foreach ($books as $idx => $b) {
                    if (($b['id'] ?? '') === $ebookId) {
                        $books[$idx]['privateFileMeta'] = $meta;
                        $books[$idx]['updatedAt'] = gmdate('c');
                        writeCollection('ebooks', $books, false);
                        break;
                    }
                }
            });
        }

        jsonResponse([
            'success' => true,
            'uploadType' => 'private_pdf',
            'privateFileMeta' => $meta,
        ]);
    }

    // Public cover or sample preview PDF
    $subFolder = ($uploadType === 'cover') ? 'ebooks_covers' : 'ebooks_previews';
    $ext = strtolower(pathinfo($originalName, PATHINFO_EXTENSION)) ?: (($uploadType === 'cover') ? 'png' : 'pdf');
    $allowedExts = ($uploadType === 'cover') ? ['png', 'jpg', 'jpeg', 'webp'] : ['pdf'];
    if (!in_array($ext, $allowedExts, true)) {
        jsonResponse(['success' => false, 'error' => 'Invalid file extension for ' . $uploadType], 400);
    }

    $safePubName = $subFolder . '_' . time() . '_' . bin2hex(random_bytes(3)) . '.' . $ext;
    $publicDir = dirname(__DIR__); // /public or /dist
    $rootDir = dirname($publicDir);
    $dirs = [
        $publicDir . '/uploads/' . $subFolder,
        $rootDir . '/uploads/' . $subFolder,
        $rootDir . '/public/uploads/' . $subFolder,
        $rootDir . '/dist/uploads/' . $subFolder,
    ];
    foreach ($dirs as $d) {
        if (!file_exists($d)) @mkdir($d, 0755, true);
        if (is_dir($d) && is_writable($d)) {
            @file_put_contents($d . '/' . $safePubName, $binary, LOCK_EX);
        }
    }
    $url = '/uploads/' . $subFolder . '/' . $safePubName;
    jsonResponse(['success' => true, 'uploadType' => $uploadType, 'url' => $url]);
}

// ADMIN RESTORE BACKUP PDF
if ($method === 'POST' && $action === 'admin-restore-backup') {
    $ebookId = trim((string)($body['ebookId'] ?? ''));
    $books = readCollection('ebooks', false);
    foreach ($books as $b) {
        if (($b['id'] ?? '') === $ebookId) {
            $meta = $b['privateFileMeta'] ?? [];
            $stored = basename((string)($meta['storedName'] ?? ($meta['seedFileName'] ?? '')));
            $backup = basename((string)($meta['backupName'] ?? ('backup_' . $stored)));
            $backupPath = $BACKUP_PDF_DIR . '/' . $backup;
            $seedPath = !empty($meta['seedFileName']) ? (__DIR__ . '/seeds/ebooks_files/' . basename($meta['seedFileName'])) : '';
            $src = file_exists($backupPath) ? $backupPath : (file_exists($seedPath) ? $seedPath : '');
            if ($src === '' || $stored === '') {
                jsonResponse(['success' => false, 'error' => 'No backup source found for this E-Book.'], 404);
            }
            @copy($src, $PRIVATE_PDF_DIR . '/' . $stored);
            jsonResponse(['success' => true, 'message' => 'Private E-Book PDF restored cleanly from backup.']);
        }
    }
    jsonResponse(['success' => false, 'error' => 'E-Book not found.'], 404);
}

// ADMIN CATEGORIES
if ($method === 'POST' && $action === 'admin-save-category') {
    if (empty($body['name'])) jsonResponse(['success' => false, 'error' => 'Category name required.'], 400);
    $saved = null;
    withLock('ebook_cats_write', function() use ($body, &$saved) {
        $cats = readCollection('ebook_categories', false);
        $id = $body['id'] ?? ('ebk_cat_' . time());
        $slug = !empty($body['slug']) ? $body['slug'] : strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '-', $body['name']), '-'));
        $found = false;
        foreach ($cats as $idx => $c) {
            if (($c['id'] ?? '') === $id) {
                $cats[$idx] = array_merge($c, $body, ['id' => $id, 'slug' => $slug]);
                $saved = $cats[$idx];
                $found = true;
                break;
            }
        }
        if (!$found) {
            $saved = array_merge($body, ['id' => $id, 'slug' => $slug, 'isActive' => true, 'displayOrder' => count($cats) + 1]);
            $cats[] = $saved;
        }
        writeCollection('ebook_categories', $cats, false);
    });
    jsonResponse(['success' => true, 'category' => $saved]);
}

if ($method === 'POST' && $action === 'admin-delete-category') {
    $id = trim((string)($body['id'] ?? ''));
    withLock('ebook_cats_write', function() use ($id) {
        $cats = array_values(array_filter(readCollection('ebook_categories', false), function($c) use ($id) {
            return ($c['id'] ?? '') !== $id;
        }));
        writeCollection('ebook_categories', $cats, false);
    });
    jsonResponse(['success' => true]);
}

// ADMIN SAVE SETTINGS
if ($method === 'POST' && $action === 'admin-save-settings') {
    $existing = getEbookSettings();
    $merged = array_merge($existing, $body, ['updatedAt' => gmdate('c')]);
    writeCollection('ebook_settings', $merged, true);
    jsonResponse(['success' => true, 'settings' => $merged]);
}

// ADMIN PROCESS REFUND + CREDIT NOTE + REVOKE DOWNLOAD ACCESS
if ($method === 'POST' && $action === 'admin-refund-order') {
    $orderId = trim((string)($body['orderId'] ?? ''));
    $reason = trim((string)($body['reason'] ?? 'Customer Refund Processed by Administrator'));
    if (!$orderId) {
        jsonResponse(['success' => false, 'error' => 'Order ID is required.'], 400);
    }

    $result = withLock('ebook_finalize', function() use ($orderId, $reason, $INVOICE_PDF_DIR) {
        $orders = readCollection('ebook_orders', false);
        $targetIdx = -1;
        foreach ($orders as $idx => $o) {
            if (($o['id'] ?? '') === $orderId) {
                $targetIdx = $idx;
                break;
            }
        }
        if ($targetIdx === -1) return ['success' => false, 'error' => 'Order not found.'];
        $order = $orders[$targetIdx];
        if (($order['paymentStatus'] ?? '') !== 'paid') {
            return ['success' => false, 'error' => 'Only paid orders can be refunded.'];
        }

        $refundAmount = isset($body['refundAmount']) && (float)$body['refundAmount'] > 0
            ? min((float)$order['grandTotal'], (float)$body['refundAmount'])
            : (float)$order['grandTotal'];

        // Attempt live Razorpay Refund API if real payment ID
        $rzpRefundId = '';
        $keyId = resolveEnvKey('RAZORPAY_KEY_ID');
        $keySecret = resolveEnvKey('RAZORPAY_KEY_SECRET');
        $payId = $order['razorpayPaymentId'] ?? '';
        if ($keyId !== '' && $keySecret !== '' && strpos($payId, 'pay_') === 0) {
            $ch = curl_init('https://api.razorpay.com/v1/payments/' . urlencode($payId) . '/refund');
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_USERPWD, $keyId . ':' . $keySecret);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
                'amount' => (int)round($refundAmount * 100),
                'notes' => ['reason' => $reason, 'orderNumber' => $order['orderNumber']],
            ]));
            curl_setopt($ch, CURLOPT_TIMEOUT, 15);
            $rResp = curl_exec($ch);
            $rCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($rResp !== false && $rCode >= 200 && $rCode < 300) {
                $rData = json_decode($rResp, true);
                $rzpRefundId = $rData['id'] ?? '';
            }
        }

        $settings = getEbookSettings();
        $nowIso = gmdate('c');
        $counters = readCollection('ebook_counters', true);
        $cnSeq = (int)($counters['creditNoteSeq'] ?? 0) + 1;
        $counters['creditNoteSeq'] = $cnSeq;
        writeCollection('ebook_counters', $counters, true);

        $cnPrefix = trim($settings['creditNotePrefix'] ?? 'CN/EBK/2026-27');
        $creditNoteNumber = $cnPrefix . '/' . str_pad((string)$cnSeq, 4, '0', STR_PAD_LEFT);

        // Update Invoice with Credit Note
        $invoices = readCollection('ebook_invoices', false);
        $updatedInvoice = null;
        foreach ($invoices as $idx => $inv) {
            if (($inv['id'] ?? '') === ($order['invoiceId'] ?? '')) {
                $invoices[$idx]['status'] = 'credited';
                $invoices[$idx]['creditNoteNumber'] = $creditNoteNumber;
                $invoices[$idx]['refundAmount'] = $refundAmount;
                $invoices[$idx]['refundReason'] = $reason;
                $invoices[$idx]['creditedAt'] = $nowIso;
                $updatedInvoice = $invoices[$idx];
                break;
            }
        }
        writeCollection('ebook_invoices', $invoices, false);

        // Revoke Download Permissions
        $permissions = readCollection('ebook_download_permissions', false);
        foreach ($permissions as $idx => $p) {
            if (($p['orderId'] ?? '') === $order['id']) {
                $permissions[$idx]['status'] = 'revoked';
                $permissions[$idx]['revokedAt'] = $nowIso;
            }
        }
        writeCollection('ebook_download_permissions', $permissions, false);

        // Update Order
        $orders[$targetIdx]['paymentStatus'] = 'refunded';
        $orders[$targetIdx]['orderStatus'] = 'refunded';
        $orders[$targetIdx]['creditNoteNumber'] = $creditNoteNumber;
        $orders[$targetIdx]['refundAmount'] = $refundAmount;
        $orders[$targetIdx]['refundReason'] = $reason;
        $orders[$targetIdx]['razorpayRefundId'] = $rzpRefundId;
        $orders[$targetIdx]['refundedAt'] = $nowIso;
        $orders[$targetIdx]['updatedAt'] = $nowIso;
        writeCollection('ebook_orders', $orders, false);

        // Send Refund & Credit Note Email
        if (!empty($settings['sendRefundEmail']) && $updatedInvoice) {
            $company = getCompanyDetails();
            $cnPdf = generateGstInvoicePdf($updatedInvoice, true);
            $html = "
            <div style='font-family:Inter,Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;'>
              <div style='background:#5B2C48;color:#FFFFFF;padding:22px 26px;'>
                <h2 style='margin:0;font-size:18px;'>Refund Confirmation & GST Credit Note</h2>
              </div>
              <div style='padding:24px 26px;font-size:14px;color:#1E293B;line-height:1.6;'>
                <p>Dear <strong>" . htmlspecialchars($order['customerName']) . "</strong>,</p>
                <p>Your refund for Order <strong>{$order['orderNumber']}</strong> has been processed and Credit Note <strong>{$creditNoteNumber}</strong> has been issued against original Invoice <strong>{$updatedInvoice['invoiceNumber']}</strong>.</p>
                <div style='background:#FFF1F2;border:1px solid #FECDD3;border-radius:8px;padding:12px 16px;margin:14px 0;font-size:13px;'>
                  <div><strong>Refund Amount:</strong> INR " . number_format($refundAmount, 2) . "</div>
                  <div><strong>Reason:</strong> " . htmlspecialchars($reason) . "</div>
                  <div><strong>Digital Access Status:</strong> Download license revoked</div>
                </div>
                <p style='font-size:12px;color:#64748B;'>The PDF GST Credit Note is attached for your records. Refunds typically settle to your original payment method within 5–7 business days.</p>
              </div>
              <div style='background:#F8FAFC;border-top:1px solid #E2E8F0;padding:14px 26px;font-size:11px;color:#64748B;'>
                {$company['legal_name']} | GSTIN: {$company['gstin']} | {$company['support_email']}
              </div>
            </div>";

            sendTransactionalEmail(
                $order['customerEmail'],
                "[Kogniti Minds] Refund & Credit Note {$creditNoteNumber} for Order {$order['orderNumber']}",
                $html,
                [['filename' => str_replace('/', '-', $creditNoteNumber) . '.pdf', 'content' => base64_encode($cnPdf)]]
            );
        }

        return [
            'success' => true,
            'order' => $orders[$targetIdx],
            'invoice' => $updatedInvoice,
            'creditNoteNumber' => $creditNoteNumber,
        ];
    });

    if (empty($result['success'])) {
        jsonResponse($result, 400);
    }
    jsonResponse($result);
}

// ADMIN MODERATE REVIEW
if ($method === 'POST' && $action === 'admin-moderate-review') {
    $reviewId = trim((string)($body['reviewId'] ?? ''));
    $status = trim((string)($body['status'] ?? 'approved')); // approved | rejected | delete
    withLock('ebook_reviews_write', function() use ($reviewId, $status) {
        $reviews = readCollection('ebook_reviews', false);
        $affectedBookId = '';
        if ($status === 'delete') {
            $reviews = array_values(array_filter($reviews, function($r) use ($reviewId, &$affectedBookId) {
                if (($r['id'] ?? '') === $reviewId) {
                    $affectedBookId = $r['ebookId'] ?? '';
                    return false;
                }
                return true;
            }));
        } else {
            foreach ($reviews as $idx => $r) {
                if (($r['id'] ?? '') === $reviewId) {
                    $reviews[$idx]['status'] = $status;
                    $affectedBookId = $r['ebookId'] ?? '';
                    break;
                }
            }
        }
        writeCollection('ebook_reviews', $reviews, false);

        if ($affectedBookId !== '') {
            $books = readCollection('ebooks', false);
            $approved = array_values(array_filter($reviews, function($r) use ($affectedBookId) {
                return ($r['ebookId'] ?? '') === $affectedBookId && ($r['status'] ?? '') === 'approved';
            }));
            foreach ($books as $bIdx => $b) {
                if (($b['id'] ?? '') === $affectedBookId) {
                    $books[$bIdx]['reviewCount'] = count($approved);
                    if (count($approved) > 0) {
                        $vals = array_map(function($r) { return max(1.0, min(5.0, (float)($r['rating'] ?? 5))); }, $approved);
                        $rawAvg = array_sum($vals) / count($vals);
                        $rounded = round($rawAvg, 1);
                        $hasBad = count(array_filter($vals, function($v) { return $v < 4.0; })) > 0;
                        if ($hasBad && $rawAvg < 5.0 && $rounded >= 5.0) $rounded = 4.9;
                        $books[$bIdx]['rating'] = max(4.0, min(5.0, $rounded));
                    } else {
                        $books[$bIdx]['rating'] = 5.0;
                    }
                    writeCollection('ebooks', $books, false);
                    break;
                }
            }
        }
    });
    jsonResponse(['success' => true]);
}

jsonResponse(['success' => false, 'error' => 'Invalid or unsupported action: ' . htmlspecialchars($action)], 400);
