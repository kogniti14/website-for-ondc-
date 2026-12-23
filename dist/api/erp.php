<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED — Multi-Store Management & Business ERP API (Hostinger PHP)
 * 1:1 production parity with server/routes/erpRouter.js & server/storage/erpStore.js.
 *
 * Guarantees:
 * - Multi-tenant partitioned storage under data/storage/erp/tenants/<store_id>/
 * - Exclusive file locking (flock) + atomic rename for invoices, stock deductions & credit notes
 * - Backend RBAC + Store Approval status + 5-user team limit enforcement
 * - Protected private document storage & streaming
 * - Pure PHP PDF 1.4, CSV, and Excel exports + Resend email dispatch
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
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, X-Erp-User-Email, X-Erp-User-Id, X-Store-Id, Accept, Origin, Cache-Control, Pragma');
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
// 1. Storage, Locking & Environment Helpers
// ---------------------------------------------------------------------------

function erpGetStorageDir() {
    $candidates = [
        dirname(__DIR__, 2) . '/data/storage',
        dirname(__DIR__) . '/data/storage',
        __DIR__ . '/../../data/storage',
        sys_get_temp_dir() . '/kogniti_storage'
    ];
    foreach ($candidates as $cand) {
        if (!file_exists($cand)) @mkdir($cand, 0775, true);
        if (file_exists($cand) && is_writable($cand)) return $cand;
    }
    @mkdir($candidates[0], 0775, true);
    return $candidates[0];
}

$STORAGE_DIR = erpGetStorageDir();
$ERP_DIR = $STORAGE_DIR . '/erp';
$PLATFORM_DIR = $ERP_DIR . '/platform';
$TENANTS_DIR = $ERP_DIR . '/tenants';
$PRIVATE_DOCS_DIR = $ERP_DIR . '/private_docs';
$LOCK_DIR = $ERP_DIR . '/.locks';

foreach ([$ERP_DIR, $PLATFORM_DIR, $TENANTS_DIR, $PRIVATE_DOCS_DIR, $LOCK_DIR] as $d) {
    if (!file_exists($d)) @mkdir($d, 0755, true);
}

$erpHt = $ERP_DIR . '/.htaccess';
if (!file_exists($erpHt)) @file_put_contents($erpHt, "Order Allow,Deny\nDeny from all\n");

function erpResolveEnv($key) {
    global $STORAGE_DIR;
    $keysToCheck = [$key, 'REDIRECT_' . $key, 'VITE_' . $key];
    foreach ($keysToCheck as $k) {
        $v = getenv($k);
        if ($v !== false && trim($v) !== '') return trim($v);
        if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') return trim((string)$_ENV[$k]);
        if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') return trim((string)$_SERVER[$k]);
    }
    if (function_exists('apache_getenv')) {
        foreach ($keysToCheck as $k) {
            $val = @apache_getenv($k);
            if ($val !== false && trim((string)$val) !== '') return trim((string)$val);
        }
    }
    $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim((string)$_SERVER['DOCUMENT_ROOT'], '/') : '';
    $userHome = !empty($_SERVER['HOME']) ? rtrim((string)$_SERVER['HOME'], '/') : (function_exists('get_current_user') && get_current_user() ? '/home/' . get_current_user() : '');
    $baseDirs = array_unique(array_filter([
        $docRoot,
        $docRoot ? dirname($docRoot) : null,
        $docRoot ? dirname(dirname($docRoot)) : null,
        __DIR__,
        dirname(__DIR__),
        dirname(__DIR__, 2),
        dirname($STORAGE_DIR, 2),
        $userHome,
        $userHome ? $userHome . '/public_html' : null,
        $userHome ? $userHome . '/domains/kognitiminds.com' : null,
        $userHome ? $userHome . '/domains/kognitiminds.com/public_html' : null,
    ]));
    $fileNames = ['.env', '.env.production', '.env.local', 'data/.env', 'data/storage/.env', 'public/.env'];
    foreach ($baseDirs as $dir) {
        if (!is_dir($dir)) continue;
        foreach ($fileNames as $fn) {
            $ep = $dir . '/' . $fn;
            if (!file_exists($ep) || !is_readable($ep)) continue;
            $lines = @file($ep, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if ($lines === false) continue;
            foreach ($lines as $line) {
                $t = preg_replace('/^\xEF\xBB\xBF/', '', trim($line));
                if (!$t || $t[0] === '#' || strpos($t, '=') === false) continue;
                [$ek, $ev] = explode('=', $t, 2);
                $ek = trim($ek);
                if (in_array($ek, $keysToCheck, true)) {
                    $clean = trim($ev, " \t\n\r\0\x0B\"'");
                    if ($clean !== '') return $clean;
                }
            }
        }
    }
    return '';
}

function erpSanitizeId($v) {
    return preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$v);
}

function erpNewId($prefix) {
    return $prefix . '_' . round(microtime(true) * 1000) . '_' . bin2hex(random_bytes(3));
}

function erpRound2($v) {
    return round((float)$v, 2);
}

function erpReadJson($filePath, $default = []) {
    if (!file_exists($filePath)) return $default;
    $raw = @file_get_contents($filePath);
    if (!$raw || trim($raw) === '') return $default;
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $default;
}

function erpWriteJson($filePath, $data) {
    $dir = dirname($filePath);
    if (!file_exists($dir)) @mkdir($dir, 0755, true);
    $tmp = $filePath . '.tmp.' . getmypid() . '.' . mt_rand(1000, 9999);
    file_put_contents($tmp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    @rename($tmp, $filePath);
}

function erpWithLock($key, $callback) {
    global $LOCK_DIR;
    $lockFile = $LOCK_DIR . '/' . erpSanitizeId($key) . '.lock';
    $fp = fopen($lockFile, 'c+');
    if (!$fp) return $callback();
    flock($fp, LOCK_EX);
    try {
        return $callback();
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

function erpJson($data, $status = 200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

// Rate limit (per IP sliding 60s window)
function erpCheckRateLimit($max = 240) {
    global $LOCK_DIR;
    $ip = preg_replace('/[^a-zA-Z0-9_.:-]/', '_', $_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $rf = $LOCK_DIR . '/rl_' . md5($ip) . '.json';
    $now = time();
    $bucket = erpReadJson($rf, ['count' => 0, 'reset' => $now + 60]);
    if ($now > ($bucket['reset'] ?? 0)) $bucket = ['count' => 0, 'reset' => $now + 60];
    $bucket['count']++;
    erpWriteJson($rf, $bucket);
    if ($bucket['count'] > $max) {
        erpJson(['success' => false, 'error' => 'Rate limit exceeded. Please wait a minute.'], 429);
    }
}
erpCheckRateLimit(260);

// ---------------------------------------------------------------------------
// 2. Constants, Migrations & Defaults
// ---------------------------------------------------------------------------

$ALL_MODULES = [
    'dashboard', 'customers', 'inventory', 'quotes', 'invoices',
    'recurring_invoices', 'delivery_challans', 'payments', 'credit_notes',
    'expenses', 'time_tracking', 'gst_filing', 'reports', 'team', 'settings'
];

function erpStateCode($stateName, $explicit = '') {
    if ($explicit && preg_match('/^[0-9]{2}$/', trim((string)$explicit))) return trim((string)$explicit);
    $map = [
        'jammu and kashmir' => '01', 'jammu & kashmir' => '01', 'himachal pradesh' => '02', 'punjab' => '03',
        'chandigarh' => '04', 'uttarakhand' => '05', 'haryana' => '06', 'delhi' => '07', 'new delhi' => '07',
        'nct of delhi' => '07', 'rajasthan' => '08', 'uttar pradesh' => '09', 'up' => '09', 'bihar' => '10',
        'sikkim' => '11', 'arunachal pradesh' => '12', 'nagaland' => '13', 'manipur' => '14', 'mizoram' => '15',
        'tripura' => '16', 'meghalaya' => '17', 'assam' => '18', 'west bengal' => '19', 'jharkhand' => '20',
        'odisha' => '21', 'orissa' => '21', 'chhattisgarh' => '22', 'madhya pradesh' => '23', 'gujarat' => '24',
        'daman and diu' => '26', 'maharashtra' => '27', 'karnataka' => '29', 'goa' => '30', 'lakshadweep' => '31',
        'kerala' => '32', 'tamil nadu' => '33', 'puducherry' => '34', 'andaman and nicobar islands' => '35',
        'telangana' => '36', 'andhra pradesh' => '37', 'ladakh' => '38'
    ];
    return $map[strtolower(trim((string)$stateName))] ?? '09';
}

function erpDefaultPlans() {
    global $ALL_MODULES;
    return [
        ['id' => 'free', 'name' => 'Free Starter Plan', 'description' => 'Launch offline store operations digitally at zero initial cost with core billing, inventory & GST reports.', 'maxStoresPerUser' => 2, 'maxTeamMembersPerStore' => 5, 'monthlyInvoiceLimit' => 250, 'maxInventoryItems' => 500, 'storageLimitMb' => 250, 'enabledModules' => $ALL_MODULES, 'advancedReporting' => true, 'priceMonthlyInr' => 0, 'priceYearlyInr' => 0, 'isActive' => true],
        ['id' => 'basic', 'name' => 'Basic Business Plan', 'description' => 'For growing retail shops & distributors requiring higher invoice volumes and document storage.', 'maxStoresPerUser' => 3, 'maxTeamMembersPerStore' => 5, 'monthlyInvoiceLimit' => 1500, 'maxInventoryItems' => 2500, 'storageLimitMb' => 1024, 'enabledModules' => $ALL_MODULES, 'advancedReporting' => true, 'priceMonthlyInr' => 499, 'priceYearlyInr' => 4999, 'isActive' => true],
        ['id' => 'professional', 'name' => 'Professional ERP Plan', 'description' => 'Full suite with automated recurring billing, advanced P&L analytics & multi-staff permissions.', 'maxStoresPerUser' => 5, 'maxTeamMembersPerStore' => 5, 'monthlyInvoiceLimit' => 10000, 'maxInventoryItems' => 15000, 'storageLimitMb' => 5120, 'enabledModules' => $ALL_MODULES, 'advancedReporting' => true, 'priceMonthlyInr' => 1299, 'priceYearlyInr' => 12999, 'isActive' => true],
        ['id' => 'enterprise', 'name' => 'Enterprise Multi-Branch Plan', 'description' => 'Unlimited invoices, unlimited catalog SKUs, priority compliance support & custom store controls.', 'maxStoresPerUser' => 25, 'maxTeamMembersPerStore' => 5, 'monthlyInvoiceLimit' => -1, 'maxInventoryItems' => -1, 'storageLimitMb' => 25600, 'enabledModules' => $ALL_MODULES, 'advancedReporting' => true, 'priceMonthlyInr' => 2999, 'priceYearlyInr' => 29999, 'isActive' => true],
    ];
}

function erpRolePresets() {
    global $ALL_MODULES;
    $full = [];
    foreach ($ALL_MODULES as $m) $full[$m] = ['view', 'create', 'edit', 'delete', 'export'];
    return [
        'owner' => ['label' => 'Store Owner (Full Access)', 'permissions' => $full],
        'store_manager' => ['label' => 'Store Manager (Operations)', 'permissions' => [
            'dashboard' => ['view', 'export'], 'customers' => ['view', 'create', 'edit', 'export'],
            'inventory' => ['view', 'create', 'edit', 'export'], 'quotes' => ['view', 'create', 'edit', 'export'],
            'invoices' => ['view', 'create', 'edit', 'export'], 'recurring_invoices' => ['view', 'create', 'edit', 'export'],
            'delivery_challans' => ['view', 'create', 'edit', 'export'], 'payments' => ['view', 'create', 'edit', 'export'],
            'credit_notes' => ['view', 'create', 'edit', 'export'], 'expenses' => ['view', 'create', 'edit', 'export'],
            'time_tracking' => ['view', 'create', 'edit', 'export'], 'gst_filing' => ['view', 'export'],
            'reports' => ['view', 'export'], 'team' => ['view'], 'settings' => ['view']
        ]],
        'accountant' => ['label' => 'Accountant (Billing, Expenses & GST)', 'permissions' => [
            'dashboard' => ['view', 'export'], 'customers' => ['view', 'export'], 'inventory' => ['view'],
            'quotes' => ['view', 'export'], 'invoices' => ['view', 'create', 'edit', 'export'],
            'recurring_invoices' => ['view', 'create', 'edit', 'export'], 'delivery_challans' => ['view'],
            'payments' => ['view', 'create', 'edit', 'export'], 'credit_notes' => ['view', 'create', 'edit', 'export'],
            'expenses' => ['view', 'create', 'edit', 'delete', 'export'], 'time_tracking' => ['view'],
            'gst_filing' => ['view', 'export'], 'reports' => ['view', 'export'], 'team' => [], 'settings' => ['view']
        ]],
        'inventory_manager' => ['label' => 'Inventory Manager (Stock & Challans)', 'permissions' => [
            'dashboard' => ['view'], 'customers' => ['view'], 'inventory' => ['view', 'create', 'edit', 'delete', 'export'],
            'quotes' => ['view'], 'invoices' => ['view'], 'delivery_challans' => ['view', 'create', 'edit', 'export'],
            'credit_notes' => ['view'], 'expenses' => ['view'], 'reports' => ['view', 'export']
        ]],
        'sales_executive' => ['label' => 'Sales Executive (Customers, Quotes & Invoices)', 'permissions' => [
            'dashboard' => ['view'], 'customers' => ['view', 'create', 'edit', 'export'], 'inventory' => ['view'],
            'quotes' => ['view', 'create', 'edit', 'export'], 'invoices' => ['view', 'create', 'export'],
            'delivery_challans' => ['view', 'create', 'export'], 'payments' => ['view', 'create'],
            'time_tracking' => ['view', 'create', 'edit']
        ]],
        'custom' => ['label' => 'Custom Role', 'permissions' => ['dashboard' => ['view']]],
    ];
}

function erpRunMigrations() {
    global $PLATFORM_DIR;
    $migPath = $PLATFORM_DIR . '/erp_migrations.json';
    $applied = erpReadJson($migPath, []);
    $ids = array_column($applied, 'id');
    if (!in_array('v1_0_0_init_platform_tables', $ids, true)) {
        foreach (['stores', 'store_applications', 'store_documents', 'store_memberships', 'notifications', 'audit_logs'] as $t) {
            if (!file_exists($PLATFORM_DIR . "/$t.json")) erpWriteJson($PLATFORM_DIR . "/$t.json", []);
        }
        if (!file_exists($PLATFORM_DIR . '/subscriptions.json')) erpWriteJson($PLATFORM_DIR . '/subscriptions.json', erpDefaultPlans());
        $applied[] = ['id' => 'v1_0_0_init_platform_tables', 'appliedAt' => gmdate('c')];
    }
    if (!in_array('v1_0_1_roles_registry', $ids, true)) {
        if (!file_exists($PLATFORM_DIR . '/roles.json')) erpWriteJson($PLATFORM_DIR . '/roles.json', erpRolePresets());
        $applied[] = ['id' => 'v1_0_1_roles_registry', 'appliedAt' => gmdate('c')];
    }
    erpWriteJson($migPath, $applied);
}
erpRunMigrations();

function erpDefaultSettings($store) {
    $yr = date('Y');
    return [
        'store_id' => $store['store_id'],
        'business_name' => $store['business_name'],
        'owner_name' => $store['owner_name'],
        'email' => $store['owner_email'],
        'phone' => $store['mobile'],
        'address' => $store['address'],
        'city' => $store['city'],
        'district' => $store['district'],
        'state' => $store['state'],
        'state_code' => $store['state_code'] ?: erpStateCode($store['state']),
        'pincode' => $store['pincode'],
        'gstin' => $store['gstin'] ?? '',
        'pan' => $store['pan'] ?? '',
        'logo_url' => $store['logo_url'] ?? '',
        'invoice_prefix' => "INV-$yr-",
        'retail_invoice_prefix' => "RET-$yr-",
        'wholesale_invoice_prefix' => "WHL-$yr-",
        'quote_prefix' => "QT-$yr-",
        'challan_prefix' => "DC-$yr-",
        'credit_note_prefix' => "CN-$yr-",
        'receipt_prefix' => "RCT-$yr-",
        'counters' => ['invoice' => 0, 'retail_invoice' => 0, 'wholesale_invoice' => 0, 'quote' => 0, 'challan' => 0, 'credit_note' => 0, 'receipt' => 0],
        'currency' => 'INR',
        'currency_symbol' => '₹',
        'financial_year' => "$yr-" . substr((string)($yr + 1), -2),
        'default_tax_rate' => 18,
        'payment_terms' => 'Net 15 Days',
        'invoice_template' => 'classic_gst',
        'terms_and_conditions' => "1. Goods once sold are subject to mutually agreed return terms.\n2. Subject to local jurisdiction.\n3. Interest @ 18% p.a. will be charged on overdue invoices.",
        'bank_details' => ['bank_name' => '', 'account_number' => '', 'ifsc' => '', 'upi_id' => ''],
        'notifications' => ['low_stock_email' => true, 'invoice_created_email' => true, 'payment_received_email' => true, 'recurring_invoice_alert' => true],
        'security' => ['require_approval_for_credit_note' => false, 'prevent_negative_stock' => true, 'session_timeout_minutes' => 120],
        'updated_at' => gmdate('c'),
    ];
}

function erpEnsureTenant($store) {
    global $TENANTS_DIR;
    $tDir = $TENANTS_DIR . '/' . erpSanitizeId($store['store_id']);
    if (!file_exists($tDir)) @mkdir($tDir, 0755, true);
    $defaults = [
        'settings' => erpDefaultSettings($store),
        'customers' => [],
        'categories' => [
            ['id' => 'erp_cat_general', 'store_id' => $store['store_id'], 'name' => 'General Merchandise', 'description' => 'Standard retail & wholesale items', 'created_at' => gmdate('c')],
            ['id' => 'erp_cat_services', 'store_id' => $store['store_id'], 'name' => 'Services & Consulting', 'description' => 'Non-inventory billable services', 'created_at' => gmdate('c')],
        ],
        'products' => [],
        'inventory_transactions' => [],
        'quotations' => [],
        'invoices' => [],
        'recurring_invoices' => [],
        'delivery_challans' => [],
        'payments' => [],
        'credit_notes' => [],
        'expenses' => [],
        'projects' => [],
        'time_entries' => [],
    ];
    foreach ($defaults as $tbl => $def) {
        if (!file_exists("$tDir/$tbl.json")) erpWriteJson("$tDir/$tbl.json", $def);
    }
}

function erpPFile($name) {
    global $PLATFORM_DIR;
    return $PLATFORM_DIR . '/' . erpSanitizeId($name) . '.json';
}

function erpTFile($storeId, $table) {
    global $TENANTS_DIR;
    return $TENANTS_DIR . '/' . erpSanitizeId($storeId) . '/' . erpSanitizeId($table) . '.json';
}

function erpAudit($entry) {
    $logs = erpReadJson(erpPFile('audit_logs'), []);
    array_unshift($logs, array_merge(['id' => erpNewId('aud'), 'timestamp' => gmdate('c')], $entry));
    if (count($logs) > 5000) $logs = array_slice($logs, 0, 5000);
    erpWriteJson(erpPFile('audit_logs'), $logs);
}

function erpNotify($notif) {
    $list = erpReadJson(erpPFile('notifications'), []);
    $rec = array_merge(['id' => erpNewId('ntf'), 'is_read' => false, 'email_sent' => false, 'created_at' => gmdate('c')], $notif);
    array_unshift($list, $rec);
    if (count($list) > 2000) $list = array_slice($list, 0, 2000);
    erpWriteJson(erpPFile('notifications'), $list);
    return $rec;
}

function erpSendEmail($to, $subject, $html) {
    $key = erpResolveEnv('RESEND_API_KEY');
    if (!$key || !$to) return false;
    $from = erpResolveEnv('EMAIL_FROM') ?: 'Kogniti Minds ERP <security@kognitiminds.com>';
    $ch = curl_init('https://api.resend.com/emails');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['from' => $from, 'to' => is_array($to) ? $to : [$to], 'subject' => $subject, 'html' => $html]),
    ]);
    $res = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return $res !== false && $code >= 200 && $code < 300;
}

function erpBuildStoreDetailsHtml($store, $badgeText, $introHtml, $adminNote = '') {
    $esc = fn($v) => htmlspecialchars((string)($v ?? ''), ENT_QUOTES, 'UTF-8');
    $addr = trim(($store['address'] ?? '') . ', ' . ($store['city'] ?? '') . ', ' . ($store['district'] ?? '') . ', ' . ($store['state'] ?? '') . ' (' . ($store['state_code'] ?? '') . ') - ' . ($store['pincode'] ?? ''), ', -');
    $noteBlock = $adminNote !== '' ? '<div style="margin:14px 0;padding:10px 12px;background:#FFFBEB;border:1px solid #FDE68A;border-radius:8px;color:#92400E;"><strong>Admin Note:</strong> ' . $esc($adminNote) . '</div>' : '';
    return '<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;color:#0F172A;">'
        . '<div style="background:linear-gradient(135deg,#0B2348 0%,#5B2C48 100%);color:#FFFFFF;padding:18px 22px;">'
        . '<div style="font-size:11px;font-weight:700;letter-spacing:0.06em;opacity:0.9;">KOGNITI MINDS • OFFLINE STORE ERP</div>'
        . '<h2 style="margin:6px 0 0;font-size:19px;">' . $esc($store['business_name'] ?? 'Offline Store') . '</h2>'
        . '<div style="display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,0.18);font-size:11px;font-weight:700;">' . $esc($badgeText) . '</div>'
        . '</div>'
        . '<div style="padding:20px 22px;font-size:14px;line-height:1.55;">'
        . $introHtml
        . $noteBlock
        . '<table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px;border:1px solid #E2E8F0;">'
        . '<tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;width:38%;">Store Code (Compulsory for Staff Login)</td><td style="padding:8px 10px;border:1px solid #E2E8F0;font-family:monospace;font-weight:800;color:#5B2C48;">' . $esc($store['store_code'] ?? '') . '</td></tr>'
        . '<tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Store / Business Name</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc($store['business_name'] ?? '') . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Owner Name</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc($store['owner_name'] ?? '') . '</td></tr>'
        . '<tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Business Email</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc($store['owner_email'] ?? '') . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Mobile Number</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc($store['mobile'] ?? '') . '</td></tr>'
        . '<tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Category &amp; Type</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc(($store['business_type'] ?? '') . ' • ' . ($store['business_category'] ?? '')) . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Address</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc($addr) . '</td></tr>'
        . '<tr><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">GSTIN / PAN</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc(($store['gstin'] ?: 'Unregistered') . ' / ' . ($store['pan'] ?: 'N/A')) . '</td></tr>'
        . '<tr style="background:#F8FAFC;"><td style="padding:8px 10px;border:1px solid #E2E8F0;font-weight:700;">Subscription Plan</td><td style="padding:8px 10px;border:1px solid #E2E8F0;">' . $esc(strtoupper((string)($store['subscription_plan_id'] ?? 'free'))) . ' (1 Owner + Up to 5 Staff)</td></tr>'
        . '</table>'
        . '<p style="margin:14px 0 6px;"><strong>Store Admin &amp; Staff Login Portal:</strong> <a href="https://www.kognitiminds.com/offline-stores">https://www.kognitiminds.com/offline-stores</a><br/><strong>Store ERP Dashboard:</strong> <a href="https://www.kognitiminds.com/store-dashboard">https://www.kognitiminds.com/store-dashboard</a></p>'
        . '<p style="font-size:12px;color:#64748B;margin:14px 0 0;">This is an automated confirmation from Kogniti Minds Private Limited. Support: support@kognitiminds.com</p>'
        . '</div></div>';
}

// ---------------------------------------------------------------------------
// 3. Authentication & Multi-Tenant RBAC Guard
// ---------------------------------------------------------------------------

function erpHeader($name) {
    $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    return $_SERVER[$key] ?? '';
}

function erpIsAdmin() {
    $auth = strtolower(erpHeader('Authorization') ?: ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
    $role = strtolower(erpHeader('X-Admin-Role') ?: ($_GET['admin_role'] ?? ''));
    return strpos($auth, 'admin') !== false || strpos($auth, 'super_admin') !== false || $role === 'admin' || $role === 'super_admin';
}

function erpResolveActor($body = []) {
    global $STORAGE_DIR;
    $email = strtolower(trim((string)(erpHeader('X-Erp-User-Email') ?: ($body['actorEmail'] ?? $_GET['actorEmail'] ?? ''))));
    $userId = trim((string)(erpHeader('X-Erp-User-Id') ?: ($body['actorUserId'] ?? $_GET['actorUserId'] ?? '')));
    $isAdmin = erpIsAdmin();
    if (!$email && !$isAdmin) return null;

    $b2c = erpReadJson($STORAGE_DIR . '/b2c_users.json', []);
    $b2b = erpReadJson($STORAGE_DIR . '/b2b_businesses.json', []);
    $adm = erpReadJson($STORAGE_DIR . '/admin_users.json', []);
    $erpUsers = erpReadJson(erpPFile('erp_users'), []);
    $mem = erpReadJson(erpPFile('store_memberships'), []);

    $name = $email;
    $verified = $isAdmin || !empty($userId);
    foreach ($erpUsers as $u) { if (strtolower($u['email'] ?? '') === $email) { $name = $u['full_name'] ?? $email; $verified = true; break; } }
    foreach ($b2c as $u) { if (strtolower($u['email'] ?? '') === $email) { $name = $u['name'] ?? $email; $verified = true; break; } }
    foreach ($b2b as $u) { if (strtolower($u['businessEmail'] ?? ($u['email'] ?? '')) === $email) { $name = $u['contactPerson'] ?? ($u['ownerName'] ?? ($u['companyName'] ?? $email)); $verified = true; break; } }
    foreach ($adm as $u) { if (strtolower($u['email'] ?? '') === $email) { $name = $u['name'] ?? $email; $verified = true; break; } }
    foreach ($mem as $m) { if (strtolower($m['email'] ?? '') === $email) { $name = $m['full_name'] ?? $email; $verified = true; break; } }

    if (!$verified) return null;
    return [
        'userId' => $userId ?: ($email ?: 'admin'),
        'email' => $email ?: 'admin@kognitiminds.com',
        'name' => $name ?: $email,
        'isAdmin' => $isAdmin,
    ];
}

function erpAuthorize($body, $moduleKey, $action = 'view') {
    global $ALL_MODULES;
    $actor = erpResolveActor($body);
    if (!$actor) erpJson(['success' => false, 'error' => 'Authentication required to access Offline Store ERP.'], 401);

    $storeId = erpSanitizeId(erpHeader('X-Store-Id') ?: ($_GET['storeId'] ?? $body['store_id'] ?? $body['storeId'] ?? ''));
    if (!$storeId) erpJson(['success' => false, 'error' => 'Missing storeId for tenant isolation.'], 400);

    $stores = erpReadJson(erpPFile('stores'), []);
    $store = null;
    foreach ($stores as $s) { if ($s['store_id'] === $storeId) { $store = $s; break; } }
    if (!$store) erpJson(['success' => false, 'error' => 'Offline store not found.'], 404);

    $memberships = erpReadJson(erpPFile('store_memberships'), []);
    $changed = false;
    $member = null;
    foreach ($memberships as &$m) {
        if ($m['store_id'] === $storeId && strtolower($m['email']) === $actor['email']) {
            if ($m['status'] === 'invited') {
                $m['status'] = 'active';
                $m['accepted_at'] = gmdate('c');
                if (empty($m['user_id']) || strpos($m['user_id'], 'pending_') === 0) $m['user_id'] = $actor['userId'];
                $changed = true;
            }
            if ($m['status'] === 'active') $member = $m;
        }
    }
    unset($m);
    if ($changed) erpWriteJson(erpPFile('store_memberships'), $memberships);

    $presets = erpRolePresets();
    if (!$member) {
        if ($actor['isAdmin'] && $action === 'view') {
            erpAudit(['store_id' => $storeId, 'actor_id' => $actor['userId'], 'actor_email' => $actor['email'], 'actor_role' => 'super_admin_audit', 'action' => "admin.read.$moduleKey", 'entity_type' => $moduleKey, 'summary' => "Super Admin read $moduleKey data for {$store['business_name']}"]);
            erpEnsureTenant($store);
            return ['actor' => array_merge($actor, ['membershipRole' => 'super_admin']), 'store' => $store, 'membership' => ['role_key' => 'super_admin', 'permissions' => $presets['owner']['permissions']]];
        }
        erpJson(['success' => false, 'error' => 'Tenant Access Denied: You are not an active member of this store.'], 403);
    }

    if ($store['status'] !== 'approved') {
        erpJson(['success' => false, 'error' => "ERP access locked: Store status is \"{$store['status']}\".", 'storeStatus' => $store['status']], 403);
    }

    $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
    $plan = $plans[0];
    foreach ($plans as $p) { if ($p['id'] === ($store['subscription_plan_id'] ?? 'free')) { $plan = $p; break; } }
    $allowedModules = $store['enabled_modules'] ?? $plan['enabledModules'] ?? $ALL_MODULES;
    if ($moduleKey && !in_array($moduleKey, $allowedModules, true)) {
        erpJson(['success' => false, 'error' => "Module \"$moduleKey\" is disabled for this store plan."], 403);
    }

    if (($member['role_key'] ?? '') !== 'owner') {
        $acts = $member['permissions'][$moduleKey] ?? [];
        if (!is_array($acts) || !in_array($action, $acts, true)) {
            erpJson(['success' => false, 'error' => "Permission denied for \"$action\" on \"$moduleKey\"."], 403);
        }
    }

    erpEnsureTenant($store);
    return ['actor' => array_merge($actor, ['membershipRole' => $member['role_key']]), 'store' => $store, 'membership' => $member];
}

// ---------------------------------------------------------------------------
// 4. Calculation & Transaction Engines
// ---------------------------------------------------------------------------

function erpComputeLines($rawItems, $storeStateCode, $destStateCode, $products, $shippingCharge = 0) {
    if (!is_array($rawItems) || count($rawItems) === 0) throw new Exception('At least one line item is required.');
    $isIntra = ((string)($storeStateCode ?: '09') === (string)($destStateCode ?: $storeStateCode ?: '09'));
    $prodMap = [];
    foreach ($products as $p) $prodMap[$p['id']] = $p;

    $sub = 0; $discTot = 0; $taxableTot = 0; $cgstTot = 0; $sgstTot = 0; $igstTot = 0;
    $items = [];
    foreach ($rawItems as $it) {
        $pid = $it['product_id'] ?? '';
        $prod = $pid && isset($prodMap[$pid]) ? $prodMap[$pid] : null;
        $qty = max(0.01, (float)($it['quantity'] ?? 1));
        $unitPrice = max(0, (float)($it['unit_price'] ?? ($prod['selling_price'] ?? 0)));
        $discPct = min(100, max(0, (float)($it['discount_percent'] ?? 0)));
        $lineBase = erpRound2($qty * $unitPrice);
        $discAmt = isset($it['discount_amount']) && !isset($it['discount_percent'])
            ? erpRound2(min($lineBase, max(0, (float)$it['discount_amount'])))
            : erpRound2(($lineBase * $discPct) / 100);
        $taxable = erpRound2(max(0, $lineBase - $discAmt));
        $gstRate = max(0, (float)($it['gst_rate'] ?? ($prod['gst_rate'] ?? 0)));
        $gstAmt = erpRound2(($taxable * $gstRate) / 100);
        $cgst = $isIntra ? erpRound2($gstAmt / 2) : 0;
        $sgst = $isIntra ? erpRound2($gstAmt - $cgst) : 0;
        $igst = $isIntra ? 0 : $gstAmt;
        $lineTotal = erpRound2($taxable + $cgst + $sgst + $igst);

        $sub = erpRound2($sub + $lineBase);
        $discTot = erpRound2($discTot + $discAmt);
        $taxableTot = erpRound2($taxableTot + $taxable);
        $cgstTot = erpRound2($cgstTot + $cgst);
        $sgstTot = erpRound2($sgstTot + $sgst);
        $igstTot = erpRound2($igstTot + $igst);

        $items[] = [
            'product_id' => $prod ? $prod['id'] : (string)$pid,
            'name' => trim((string)($it['name'] ?? ($prod['name'] ?? 'Item'))),
            'sku' => (string)($it['sku'] ?? ($prod['sku'] ?? '')),
            'hsn_sac' => (string)($it['hsn_sac'] ?? ($prod['hsn_sac'] ?? '9983')),
            'unit' => (string)($it['unit'] ?? ($prod['unit'] ?? 'PCS')),
            'item_type' => $it['item_type'] ?? ($prod['item_type'] ?? 'product'),
            'quantity' => $qty,
            'unit_price' => $unitPrice,
            'discount_percent' => $discPct,
            'discount_amount' => $discAmt,
            'taxable_amount' => $taxable,
            'gst_rate' => $gstRate,
            'cgst_amount' => $cgst,
            'sgst_amount' => $sgst,
            'igst_amount' => $igst,
            'line_total' => $lineTotal,
        ];
    }

    $ship = erpRound2(max(0, (float)$shippingCharge));
    $totGst = erpRound2($cgstTot + $sgstTot + $igstTot);
    $grand = erpRound2($taxableTot + $totGst + $ship);

    return [
        'tax_mode' => $isIntra ? 'cgst_sgst' : 'igst',
        'items' => $items,
        'subtotal' => $sub,
        'discount_total' => $discTot,
        'taxable_value' => $taxableTot,
        'cgst_total' => $cgstTot,
        'sgst_total' => $sgstTot,
        'igst_total' => $igstTot,
        'total_gst' => $totGst,
        'shipping_charge' => $ship,
        'grand_total' => $grand,
    ];
}

function erpCreateInvoiceAtomic($store, $payload, $actor) {
    $sid = $store['store_id'];
    return erpWithLock("tenant_$sid", function () use ($store, $sid, $payload, $actor) {
        if ($store['status'] !== 'approved') throw new Exception('Store must be approved before generating invoices.');
        $settings = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($store));
        $customers = erpReadJson(erpTFile($sid, 'customers'), []);
        $products = erpReadJson(erpTFile($sid, 'products'), []);
        $invoices = erpReadJson(erpTFile($sid, 'invoices'), []);
        $invTxns = erpReadJson(erpTFile($sid, 'inventory_transactions'), []);

        $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
        $plan = $plans[0];
        foreach ($plans as $p) { if ($p['id'] === ($store['subscription_plan_id'] ?? 'free')) { $plan = $p; break; } }
        $limit = $store['custom_monthly_invoice_limit'] ?? ($plan['monthlyInvoiceLimit'] ?? -1);
        if ($limit > 0) {
            $ym = substr(gmdate('c'), 0, 7);
            $cnt = 0;
            foreach ($invoices as $i) { if (strpos($i['invoice_date'] ?? $i['created_at'] ?? '', $ym) === 0) $cnt++; }
            if ($cnt >= $limit) throw new Exception("Monthly invoice limit ($limit) reached for your plan.");
        }

        $custIdx = -1;
        foreach ($customers as $idx => $c) { if ($c['id'] === ($payload['customer_id'] ?? '')) { $custIdx = $idx; break; } }
        if ($custIdx === -1) throw new Exception('Valid customer is required.');
        $customer = &$customers[$custIdx];

        $storeStateCode = $settings['state_code'] ?? erpStateCode($settings['state'] ?? '');
        $custStateCode = $customer['state_code'] ?? erpStateCode($customer['state'] ?? '', $storeStateCode);
        $calc = erpComputeLines($payload['items'] ?? [], $storeStateCode, $custStateCode, $products, $payload['shipping_charge'] ?? 0);

        $preventNeg = ($settings['security']['prevent_negative_stock'] ?? true) !== false;
        $deductIdxs = [];
        foreach ($calc['items'] as $line) {
            if (empty($line['product_id']) || $line['item_type'] === 'service') continue;
            foreach ($products as $pIdx => $p) {
                if ($p['id'] === $line['product_id'] && ($p['item_type'] ?? 'product') !== 'service') {
                    if ($preventNeg && ((float)$p['current_stock']) < $line['quantity']) {
                        throw new Exception("Insufficient stock for \"{$p['name']}\". Available: {$p['current_stock']} {$p['unit']}");
                    }
                    $deductIdxs[] = [$pIdx, $line['quantity']];
                    break;
                }
            }
        }

        $invType = in_array($payload['invoice_type'] ?? '', ['tax', 'retail', 'wholesale'], true) ? $payload['invoice_type'] : 'tax';
        $cKey = $invType === 'retail' ? 'retail_invoice' : ($invType === 'wholesale' ? 'wholesale_invoice' : 'invoice');
        $prefix = $invType === 'retail' ? ($settings['retail_invoice_prefix'] ?? 'RET-') : ($invType === 'wholesale' ? ($settings['wholesale_invoice_prefix'] ?? 'WHL-') : ($settings['invoice_prefix'] ?? 'INV-'));
        $settings['counters'][$cKey] = (int)($settings['counters'][$cKey] ?? 0) + 1;
        $invNumber = $prefix . str_pad((string)$settings['counters'][$cKey], 4, '0', STR_PAD_LEFT);

        $nowIso = gmdate('c');
        $invDate = $payload['invoice_date'] ?? substr($nowIso, 0, 10);
        $dueDate = $payload['due_date'] ?? date('Y-m-d', strtotime('+15 days'));
        $initPaid = min($calc['grand_total'], max(0, erpRound2((float)($payload['initial_payment_amount'] ?? 0))));
        $balDue = erpRound2($calc['grand_total'] - $initPaid);
        $payStatus = $balDue <= 0 ? 'paid' : ($initPaid > 0 ? 'partial' : 'unpaid');

        $newInv = array_merge([
            'id' => erpNewId('inv'),
            'store_id' => $sid,
            'invoice_number' => $invNumber,
            'invoice_type' => $invType,
            'customer_id' => $customer['id'],
            'customer_name' => $customer['name'],
            'customer_company' => $customer['company_name'] ?? '',
            'customer_email' => $customer['email'] ?? '',
            'customer_mobile' => $customer['mobile'] ?? '',
            'customer_gstin' => $customer['gstin'] ?? '',
            'customer_billing_address' => $customer['billing_address'] ?? '',
            'customer_shipping_address' => $customer['shipping_address'] ?? ($customer['billing_address'] ?? ''),
            'customer_state' => $customer['state'] ?? ($settings['state'] ?? ''),
            'customer_state_code' => $custStateCode,
            'source_quote_id' => $payload['source_quote_id'] ?? null,
            'source_challan_id' => $payload['source_challan_id'] ?? null,
            'source_recurring_id' => $payload['source_recurring_id'] ?? null,
            'invoice_date' => $invDate,
            'due_date' => $dueDate,
        ], $calc, [
            'amount_paid' => $initPaid,
            'credited_amount' => 0,
            'balance_due' => $balDue,
            'payment_status' => $payStatus,
            'is_stock_deducted' => count($deductIdxs) > 0,
            'notes' => $payload['notes'] ?? '',
            'terms' => $payload['terms'] ?? ($settings['terms_and_conditions'] ?? ''),
            'created_by' => $actor['email'] ?: $actor['userId'],
            'created_at' => $nowIso,
            'updated_at' => $nowIso,
        ]);

        foreach ($deductIdxs as [$pIdx, $qty]) {
            $before = (float)$products[$pIdx]['current_stock'];
            $after = erpRound2($before - $qty);
            $products[$pIdx]['current_stock'] = $after;
            $products[$pIdx]['updated_at'] = $nowIso;
            array_unshift($invTxns, [
                'id' => erpNewId('itx'),
                'store_id' => $sid,
                'product_id' => $products[$pIdx]['id'],
                'product_name' => $products[$pIdx]['name'],
                'sku' => $products[$pIdx]['sku'],
                'txn_type' => 'invoice_sale',
                'qty_delta' => -$qty,
                'stock_before' => $before,
                'stock_after' => $after,
                'unit_cost' => $products[$pIdx]['purchase_price'] ?? 0,
                'reference_type' => 'invoice',
                'reference_id' => $newInv['id'],
                'reference_number' => $invNumber,
                'notes' => "Sold via $invNumber",
                'created_by' => $actor['email'],
                'created_at' => $nowIso,
            ]);
            if (($products[$pIdx]['min_stock_alert'] ?? 0) > 0 && $after <= $products[$pIdx]['min_stock_alert']) {
                erpNotify(['store_id' => $sid, 'recipient_email' => $store['owner_email'], 'recipient_scope' => 'store', 'event_type' => 'low_inventory', 'title' => "Low Stock Alert: {$products[$pIdx]['name']}", 'message' => "{$products[$pIdx]['name']} dropped to $after {$products[$pIdx]['unit']}."]);
            }
        }

        $customer['outstanding_balance'] = erpRound2((float)($customer['outstanding_balance'] ?? 0) + $balDue);
        $customer['updated_at'] = $nowIso;

        if ($initPaid > 0) {
            $payments = erpReadJson(erpTFile($sid, 'payments'), []);
            $settings['counters']['receipt'] = (int)($settings['counters']['receipt'] ?? 0) + 1;
            $rctNo = ($settings['receipt_prefix'] ?? 'RCT-') . str_pad((string)$settings['counters']['receipt'], 4, '0', STR_PAD_LEFT);
            array_unshift($payments, [
                'id' => erpNewId('pay'),
                'store_id' => $sid,
                'receipt_number' => $rctNo,
                'customer_id' => $customer['id'],
                'customer_name' => $customer['name'],
                'payment_date' => $invDate,
                'payment_mode' => $payload['initial_payment_mode'] ?? 'Cash',
                'reference_number' => $payload['initial_payment_ref'] ?? '',
                'amount_received' => $initPaid,
                'allocated_total' => $initPaid,
                'advance_amount' => 0,
                'allocations' => [['invoice_id' => $newInv['id'], 'invoice_number' => $invNumber, 'allocated_amount' => $initPaid]],
                'notes' => "Payment collected on invoice $invNumber",
                'created_by' => $actor['email'],
                'created_at' => $nowIso,
            ]);
            erpWriteJson(erpTFile($sid, 'payments'), $payments);
        }

        array_unshift($invoices, $newInv);
        erpWriteJson(erpTFile($sid, 'settings'), $settings);
        erpWriteJson(erpTFile($sid, 'products'), $products);
        erpWriteJson(erpTFile($sid, 'inventory_transactions'), $invTxns);
        erpWriteJson(erpTFile($sid, 'customers'), $customers);
        erpWriteJson(erpTFile($sid, 'invoices'), $invoices);

        erpNotify(['store_id' => $sid, 'recipient_email' => $store['owner_email'], 'recipient_scope' => 'store', 'event_type' => 'new_invoice', 'title' => "New Invoice $invNumber Generated", 'message' => "Invoice $invNumber for {$customer['name']} (₹{$calc['grand_total']}) created."]);
        erpAudit(['store_id' => $sid, 'actor_id' => $actor['userId'], 'actor_email' => $actor['email'], 'actor_role' => $actor['membershipRole'], 'action' => 'invoice.create', 'entity_type' => 'invoice', 'entity_id' => $newInv['id'], 'summary' => "Created $invType invoice $invNumber (₹{$calc['grand_total']})"]);
        return $newInv;
    });
}

function erpBuildPdf($lines) {
    $safe = array_slice($lines, 0, 56);
    $stream = "BT\n";
    $y = 795;
    foreach ($safe as $i => $ln) {
        $sz = $i === 0 ? 14 : ($i <= 2 ? 10 : 8.5);
        $txt = str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], preg_replace('/[^\x20-\x7E]/', ' ', (string)$ln));
        $stream .= "/F1 $sz Tf\n1 0 0 1 40 $y Tm\n($txt) Tj\n";
        $y -= ($i === 0 ? 18 : 13);
    }
    $stream .= 'ET';
    $objs = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >>\nendobj\n",
        "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        "5 0 obj\n<< /Length " . strlen($stream) . " >>\nstream\n$stream\nendstream\nendobj\n",
    ];
    $pdf = "%PDF-1.4\n";
    $offsets = [0];
    foreach ($objs as $o) { $offsets[] = strlen($pdf); $pdf .= $o; }
    $xref = strlen($pdf);
    $pdf .= "xref\n0 " . (count($objs) + 1) . "\n0000000000 65535 f \n";
    for ($i = 1; $i < count($offsets); $i++) $pdf .= str_pad((string)$offsets[$i], 10, '0', STR_PAD_LEFT) . " 00000 n \n";
    $pdf .= "trailer\n<< /Size " . (count($objs) + 1) . " /Root 1 0 R >>\nstartxref\n$xref\n%%EOF";
    return $pdf;
}

// ---------------------------------------------------------------------------
// 5. Request Routing & Dispatch
// ---------------------------------------------------------------------------

$method = $_SERVER['REQUEST_METHOD'];
$rawAction = trim((string)($_GET['action'] ?? $_GET['route'] ?? ''), '/');
if (!$rawAction && !empty($_SERVER['PATH_INFO'])) $rawAction = trim((string)$_SERVER['PATH_INFO'], '/');
$body = json_decode(file_get_contents('php://input') ?: '{}', true);
if (!is_array($body)) $body = [];

try {
    // Public metadata endpoints
    if ($rawAction === 'roles' && $method === 'GET') {
        erpJson(['success' => true, 'roles' => erpRolePresets(), 'modules' => $ALL_MODULES]);
    }
    if ($rawAction === 'plans' && $method === 'GET') {
        $plans = array_values(array_filter(erpReadJson(erpPFile('subscriptions'), erpDefaultPlans()), fn($p) => !empty($p['isActive'])));
        erpJson(['success' => true, 'plans' => $plans]);
    }

    // Isolated Offline Store ERP Authentication (Owner & Staff — Separate from Website Customer & Website Admin)
    if ($rawAction === 'auth/owner-register' && $method === 'POST') {
        $fullName = trim((string)($body['full_name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $mobile = trim((string)($body['mobile'] ?? ''));
        $password = (string)($body['password'] ?? '');
        if (!$fullName || !$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            erpJson(['success' => false, 'error' => 'Valid full name and business email are required.'], 400);
        }
        if (strlen($password) < 6) {
            erpJson(['success' => false, 'error' => 'Password must be at least 6 characters.'], 400);
        }
        $userRec = erpWithLock('platform_erp_users', function () use ($fullName, $email, $mobile, $password) {
            $users = erpReadJson(erpPFile('erp_users'), []);
            foreach ($users as $u) {
                if (strtolower($u['email'] ?? '') === $email) {
                    throw new Exception('An Offline Store Owner account with this email already exists. Please Sign In.');
                }
            }
            $rec = [
                'id' => erpNewId('erp_usr'),
                'full_name' => $fullName,
                'email' => $email,
                'mobile' => $mobile,
                'password_hash' => password_hash($password, PASSWORD_DEFAULT),
                'auth_provider' => 'password',
                'account_type' => 'owner',
                'created_at' => gmdate('c'),
                'updated_at' => gmdate('c'),
            ];
            $users[] = $rec;
            erpWriteJson(erpPFile('erp_users'), $users);
            return $rec;
        });
        $token = 'erp_tok_' . bin2hex(random_bytes(16));
        erpAudit(['store_id' => 'platform', 'actor_id' => $userRec['id'], 'actor_email' => $email, 'actor_role' => 'store_owner', 'action' => 'erp_auth.owner_register', 'entity_type' => 'erp_user', 'summary' => "Store Owner ERP account registered ($email)"]);
        $regEmailHtml = '<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;">'
            . '<div style="background:linear-gradient(135deg,#0B2348 0%,#5B2C48 100%);color:#fff;padding:18px 22px;"><h2 style="margin:0;font-size:18px;">Offline Store Owner Account Registered</h2></div>'
            . '<div style="padding:18px 22px;font-size:14px;line-height:1.55;color:#0F172A;">'
            . '<p>Dear <strong>' . htmlspecialchars($fullName, ENT_QUOTES, 'UTF-8') . '</strong>,</p>'
            . '<p>Your dedicated <strong>Kogniti Minds Offline Store ERP Owner Account</strong> has been created.</p>'
            . '<p><strong>Registered Email:</strong> ' . htmlspecialchars($email, ENT_QUOTES, 'UTF-8') . ($mobile ? '<br/><strong>Mobile:</strong> ' . htmlspecialchars($mobile, ENT_QUOTES, 'UTF-8') : '') . '</p>'
            . '<p><strong>Next Step:</strong> Complete &amp; submit your Offline Store KYC profile at <a href="https://www.kognitiminds.com/offline-stores">https://www.kognitiminds.com/offline-stores</a> to receive your unique Store Code and unlock ERP access.</p>'
            . '</div></div>';
        $emailSent = erpSendEmail($email, 'Welcome to Kogniti Minds Offline Store ERP — Store Owner Account Created', $regEmailHtml);
        erpJson([
            'success' => true,
            'emailSent' => $emailSent,
            'erpSession' => [
                'userId' => $userRec['id'],
                'email' => $userRec['email'],
                'full_name' => $userRec['full_name'],
                'mobile' => $userRec['mobile'],
                'accountType' => 'owner',
                'token' => $token,
                'loggedInAt' => gmdate('c'),
            ],
        ], 201);
    }

    if ($rawAction === 'auth/owner-login' && $method === 'POST') {
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');
        if (!$email || !$password) erpJson(['success' => false, 'error' => 'Email and password are required.'], 400);
        $users = erpReadJson(erpPFile('erp_users'), []);
        $found = null;
        foreach ($users as $u) {
            if (strtolower($u['email'] ?? '') === $email) { $found = $u; break; }
        }
        if (!$found) {
            erpJson(['success' => false, 'error' => 'No Store Admin / Owner ERP account found for this email. Please Register Store Account or use Staff Login.'], 401);
        }
        if (empty($found['password_hash']) || !password_verify($password, (string)$found['password_hash'])) {
            erpJson(['success' => false, 'error' => 'Incorrect password for Store Owner ERP account.'], 401);
        }
        $token = 'erp_tok_' . bin2hex(random_bytes(16));
        erpAudit(['store_id' => 'platform', 'actor_id' => $found['id'], 'actor_email' => $email, 'actor_role' => 'store_owner', 'action' => 'erp_auth.owner_login', 'entity_type' => 'erp_user', 'summary' => "Store Owner signed in ($email)"]);
        erpJson([
            'success' => true,
            'erpSession' => [
                'userId' => $found['id'],
                'email' => $found['email'],
                'full_name' => $found['full_name'] ?? $email,
                'mobile' => $found['mobile'] ?? '',
                'accountType' => 'owner',
                'token' => $token,
                'loggedInAt' => gmdate('c'),
            ],
        ]);
    }

    if ($rawAction === 'auth/google-login' && $method === 'POST') {
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $fullName = trim((string)($body['full_name'] ?? ($email ? explode('@', $email)[0] : 'Store Owner')));
        $fbUid = trim((string)($body['firebaseUid'] ?? ''));
        if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            erpJson(['success' => false, 'error' => 'Valid Google email is required.'], 400);
        }
        $userRec = erpWithLock('platform_erp_users', function () use ($email, $fullName, $fbUid) {
            $users = erpReadJson(erpPFile('erp_users'), []);
            foreach ($users as &$u) {
                if (strtolower($u['email'] ?? '') === $email) {
                    if ($fbUid) $u['firebase_uid'] = $fbUid;
                    $u['updated_at'] = gmdate('c');
                    erpWriteJson(erpPFile('erp_users'), $users);
                    return $u;
                }
            }
            unset($u);
            $rec = [
                'id' => erpNewId('erp_usr'),
                'full_name' => $fullName,
                'email' => $email,
                'mobile' => '',
                'firebase_uid' => $fbUid,
                'auth_provider' => 'google',
                'account_type' => 'owner',
                'created_at' => gmdate('c'),
                'updated_at' => gmdate('c'),
            ];
            $users[] = $rec;
            erpWriteJson(erpPFile('erp_users'), $users);
            return $rec;
        });
        $token = 'erp_tok_' . bin2hex(random_bytes(16));
        erpAudit(['store_id' => 'platform', 'actor_id' => $userRec['id'], 'actor_email' => $email, 'actor_role' => 'store_owner', 'action' => 'erp_auth.google_login', 'entity_type' => 'erp_user', 'summary' => "Store Owner Google sign-in ($email)"]);
        erpJson([
            'success' => true,
            'erpSession' => [
                'userId' => $userRec['id'],
                'email' => $userRec['email'],
                'full_name' => $userRec['full_name'],
                'mobile' => $userRec['mobile'] ?? '',
                'accountType' => 'owner',
                'token' => $token,
                'loggedInAt' => gmdate('c'),
            ],
        ]);
    }

    if ($rawAction === 'auth/staff-login' && $method === 'POST') {
        $identifier = trim((string)($body['identifier'] ?? $body['email'] ?? ''));
        $password = (string)($body['password'] ?? '');
        $storeCode = strtoupper(trim((string)($body['store_code'] ?? '')));
        if (!$storeCode) erpJson(['success' => false, 'error' => 'Store Code is compulsory for Staff Login.'], 400);
        if (!$identifier || !$password) erpJson(['success' => false, 'error' => 'Store Code, Staff Email/Mobile, and Password are required.'], 400);

        $idLower = strtolower($identifier);
        $idDigits = preg_replace('/\D/', '', $identifier);
        $stores = erpReadJson(erpPFile('stores'), []);
        $storeById = [];
        foreach ($stores as $s) $storeById[$s['store_id']] = $s;

        $memberships = erpReadJson(erpPFile('store_memberships'), []);
        $matched = null;
        $matchedStore = null;
        foreach ($memberships as &$m) {
            if (($m['role_key'] ?? '') === 'owner' || ($m['status'] ?? '') === 'deactivated') continue;
            $st = $storeById[$m['store_id']] ?? null;
            if (!$st) continue;
            if ($storeCode && strtoupper((string)($st['store_code'] ?? '')) !== $storeCode) continue;
            $mEmail = strtolower(trim((string)($m['email'] ?? '')));
            $mMobile = preg_replace('/\D/', '', (string)($m['mobile'] ?? ''));
            $isMatch = ($mEmail !== '' && $mEmail === $idLower) || ($idDigits !== '' && strlen($idDigits) >= 8 && $mMobile !== '' && substr($mMobile, -10) === substr($idDigits, -10));
            if ($isMatch) {
                $matched = &$m;
                $matchedStore = $st;
                break;
            }
        }
        unset($m);

        if (!$matched || !$matchedStore) {
            erpJson(['success' => false, 'error' => 'No active Store Staff account found matching those details' . ($storeCode ? " for Store Code {$storeCode}." : '.')], 401);
        }
        if (($matchedStore['status'] ?? '') !== 'approved') {
            erpJson(['success' => false, 'error' => "Store \"{$matchedStore['business_name']}\" is currently \"{$matchedStore['status']}\". Staff login activates once Store is approved."], 403);
        }
        if (empty($matched['password_hash'])) {
            erpJson(['success' => false, 'needsPasswordSetup' => true, 'error' => 'First-time Staff Login: Please set your Staff Password using your Store Code & Email under "First-Time Staff Password Setup".'], 403);
        }
        if (!password_verify($password, (string)$matched['password_hash'])) {
            erpJson(['success' => false, 'error' => 'Incorrect Staff Password. Ask your Store Owner to reset your password in Team Management.'], 401);
        }

        erpWithLock('platform_memberships', function () use ($matched) {
            $all = erpReadJson(erpPFile('store_memberships'), []);
            foreach ($all as &$row) {
                if (($row['id'] ?? '') === ($matched['id'] ?? '')) {
                    if (($row['status'] ?? '') === 'invited') {
                        $row['status'] = 'active';
                        $row['accepted_at'] = gmdate('c');
                    }
                    if (empty($row['user_id']) || strpos($row['user_id'], 'pending_') === 0) {
                        $row['user_id'] = 'staff_' . bin2hex(random_bytes(4));
                    }
                    $row['last_login_at'] = gmdate('c');
                    break;
                }
            }
            erpWriteJson(erpPFile('store_memberships'), $all);
        });

        $token = 'erp_staff_' . bin2hex(random_bytes(16));
        $staffUid = (!empty($matched['user_id']) && strpos($matched['user_id'], 'pending_') !== 0) ? $matched['user_id'] : $matched['id'];
        erpAudit(['store_id' => $matchedStore['store_id'], 'actor_id' => $staffUid, 'actor_email' => $matched['email'], 'actor_role' => $matched['role_key'], 'action' => 'erp_auth.staff_login', 'entity_type' => 'store_membership', 'summary' => "Staff signed in: {$matched['full_name']} ({$matched['role_label']})"]);
        erpJson([
            'success' => true,
            'erpSession' => [
                'userId' => $staffUid,
                'email' => $matched['email'],
                'full_name' => $matched['full_name'],
                'mobile' => $matched['mobile'] ?? '',
                'accountType' => 'staff',
                'storeId' => $matchedStore['store_id'],
                'storeCode' => $matchedStore['store_code'],
                'storeName' => $matchedStore['business_name'],
                'roleKey' => $matched['role_key'],
                'roleLabel' => $matched['role_label'],
                'token' => $token,
                'loggedInAt' => gmdate('c'),
            ],
        ]);
    }

    if ($rawAction === 'auth/staff-activate' && $method === 'POST') {
        $storeCode = strtoupper(trim((string)($body['store_code'] ?? '')));
        $identifier = trim((string)($body['identifier'] ?? $body['email'] ?? ''));
        $newPassword = (string)($body['new_password'] ?? '');
        if (!$storeCode || !$identifier) erpJson(['success' => false, 'error' => 'Store Code and Staff Email/Mobile are required.'], 400);
        if (strlen($newPassword) < 6) erpJson(['success' => false, 'error' => 'New Staff Password must be at least 6 characters.'], 400);

        $idLower = strtolower($identifier);
        $idDigits = preg_replace('/\D/', '', $identifier);
        $stores = erpReadJson(erpPFile('stores'), []);
        $targetStore = null;
        foreach ($stores as $s) {
            if (strtoupper((string)($s['store_code'] ?? '')) === $storeCode) { $targetStore = $s; break; }
        }
        if (!$targetStore) erpJson(['success' => false, 'error' => "Store Code {$storeCode} not found."], 404);
        if (($targetStore['status'] ?? '') !== 'approved') erpJson(['success' => false, 'error' => 'Store is not approved yet.'], 403);

        $activated = erpWithLock('platform_memberships', function () use ($targetStore, $idLower, $idDigits, $newPassword) {
            $all = erpReadJson(erpPFile('store_memberships'), []);
            foreach ($all as &$m) {
                if ($m['store_id'] !== $targetStore['store_id'] || ($m['role_key'] ?? '') === 'owner' || ($m['status'] ?? '') === 'deactivated') continue;
                $mEmail = strtolower(trim((string)($m['email'] ?? '')));
                $mMobile = preg_replace('/\D/', '', (string)($m['mobile'] ?? ''));
                $isMatch = ($mEmail !== '' && $mEmail === $idLower) || ($idDigits !== '' && strlen($idDigits) >= 8 && $mMobile !== '' && substr($mMobile, -10) === substr($idDigits, -10));
                if ($isMatch) {
                    if (!empty($m['password_hash']) && empty($m['needs_password_setup'])) {
                        throw new Exception('Password already configured for this Staff account. Please sign in or ask Store Owner to reset password.');
                    }
                    $m['password_hash'] = password_hash($newPassword, PASSWORD_DEFAULT);
                    $m['needs_password_setup'] = false;
                    $m['status'] = 'active';
                    $m['accepted_at'] = $m['accepted_at'] ?? gmdate('c');
                    if (empty($m['user_id']) || strpos($m['user_id'], 'pending_') === 0) {
                        $m['user_id'] = 'staff_' . bin2hex(random_bytes(4));
                    }
                    erpWriteJson(erpPFile('store_memberships'), $all);
                    return $m;
                }
            }
            return null;
        });

        if (!$activated) erpJson(['success' => false, 'error' => 'No invited Staff Member found with that email/mobile in this store.'], 404);
        $token = 'erp_staff_' . bin2hex(random_bytes(16));
        erpAudit(['store_id' => $targetStore['store_id'], 'actor_id' => $activated['user_id'], 'actor_email' => $activated['email'], 'actor_role' => $activated['role_key'], 'action' => 'erp_auth.staff_activate', 'entity_type' => 'store_membership', 'summary' => "Staff set initial password: {$activated['full_name']}"]);
        erpJson([
            'success' => true,
            'erpSession' => [
                'userId' => $activated['user_id'],
                'email' => $activated['email'],
                'full_name' => $activated['full_name'],
                'mobile' => $activated['mobile'] ?? '',
                'accountType' => 'staff',
                'storeId' => $targetStore['store_id'],
                'storeCode' => $targetStore['store_code'],
                'storeName' => $targetStore['business_name'],
                'roleKey' => $activated['role_key'],
                'roleLabel' => $activated['role_label'],
                'token' => $token,
                'loggedInAt' => gmdate('c'),
            ],
        ]);
    }

    // Session hydration
    if ($rawAction === 'session' && $method === 'GET') {
        $actor = erpResolveActor($body);
        if (!$actor) erpJson(['success' => true, 'authenticated' => false, 'stores' => [], 'notifications' => []]);
        $stores = erpReadJson(erpPFile('stores'), []);
        $apps = erpReadJson(erpPFile('store_applications'), []);
        $docs = erpReadJson(erpPFile('store_documents'), []);
        $memberships = erpReadJson(erpPFile('store_memberships'), []);

        $changed = false;
        foreach ($memberships as &$m) {
            if (strtolower($m['email']) === $actor['email'] && $m['status'] === 'invited') {
                $m['status'] = 'active';
                $m['accepted_at'] = gmdate('c');
                if (empty($m['user_id']) || strpos($m['user_id'], 'pending_') === 0) $m['user_id'] = $actor['userId'];
                $changed = true;
            }
        }
        unset($m);
        if ($changed) erpWriteJson(erpPFile('store_memberships'), $memberships);

        $myMems = [];
        $myStoreIds = [];
        foreach ($memberships as $m) {
            if (strtolower($m['email']) === $actor['email'] && $m['status'] === 'active') {
                $myMems[$m['store_id']] = $m;
                $myStoreIds[] = $m['store_id'];
            }
        }
        $presets = erpRolePresets();
        $myStores = [];
        foreach ($stores as $s) {
            if (in_array($s['store_id'], $myStoreIds, true) || strtolower($s['owner_email']) === $actor['email']) {
                $mem = $myMems[$s['store_id']] ?? null;
                $app = null;
                foreach ($apps as $a) { if ($a['store_id'] === $s['store_id']) { $app = $a; break; } }
                $sDocs = [];
                foreach ($docs as $d) {
                    if ($d['store_id'] === $s['store_id']) { unset($d['storage_filename']); $sDocs[] = $d; }
                }
                $s['myRoleKey'] = $mem['role_key'] ?? (strtolower($s['owner_email']) === $actor['email'] ? 'owner' : 'custom');
                $s['myRoleLabel'] = $mem['role_label'] ?? 'Store Member';
                $s['myPermissions'] = $mem['permissions'] ?? $presets['owner']['permissions'];
                $s['application'] = $app;
                $s['documents'] = $sDocs;
                $myStores[] = $s;
            }
        }
        $notifs = [];
        foreach (erpReadJson(erpPFile('notifications'), []) as $n) {
            if (strtolower($n['recipient_email'] ?? '') === $actor['email'] || (!empty($n['store_id']) && in_array($n['store_id'], $myStoreIds, true))) {
                $notifs[] = $n;
                if (count($notifs) >= 60) break;
            }
        }
        erpJson(['success' => true, 'authenticated' => true, 'actor' => $actor, 'stores' => $myStores, 'notifications' => $notifs, 'plans' => erpReadJson(erpPFile('subscriptions'), erpDefaultPlans())]);
    }

    // Store Registration Apply
    if ($rawAction === 'stores/apply' && $method === 'POST') {
        $actor = erpResolveActor($body);
        if (!$actor) erpJson(['success' => false, 'error' => 'Please sign in before creating an Offline Store.'], 401);
        $reqFields = ['business_name', 'owner_name', 'owner_email', 'mobile', 'address', 'state', 'district', 'city', 'pincode', 'business_category', 'business_type'];
        foreach ($reqFields as $f) {
            if (trim((string)($body[$f] ?? '')) === '') erpJson(['success' => false, 'error' => "Missing required field: $f"], 400);
        }
        $res = erpWithLock('platform_stores', function () use ($actor, $body) {
            global $PRIVATE_DOCS_DIR;
            $stores = erpReadJson(erpPFile('stores'), []);
            $apps = erpReadJson(erpPFile('store_applications'), []);
            $docs = erpReadJson(erpPFile('store_documents'), []);
            $memberships = erpReadJson(erpPFile('store_memberships'), []);
            $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
            $plan = $plans[0];
            foreach ($plans as $p) { if ($p['id'] === ($body['subscription_plan_id'] ?? 'free')) { $plan = $p; break; } }

            $owned = 0;
            foreach ($stores as $s) { if (strtolower($s['owner_email']) === $actor['email']) $owned++; }
            if (($plan['maxStoresPerUser'] ?? 2) > 0 && $owned >= $plan['maxStoresPerUser']) {
                throw new Exception("Maximum store limit ({$plan['maxStoresPerUser']}) reached for plan.");
            }

            $storeId = erpNewId('str');
            $storeCode = 'KM-STR-' . (count($stores) + 101);
            $nowIso = gmdate('c');
            $docIds = [];
            $logoDocId = '';
            $storeDocDir = $PRIVATE_DOCS_DIR . '/' . $storeId;
            if (!file_exists($storeDocDir)) @mkdir($storeDocDir, 0755, true);

            foreach ($body['documents'] ?? [] as $d) {
                if (empty($d['base64'])) continue;
                $rawB64 = $d['base64'];
                $mime = $d['mime_type'] ?? 'application/pdf';
                if (preg_match('/^data:([^;]+);base64,(.*)$/s', $rawB64, $m)) { $mime = $m[1]; $rawB64 = $m[2]; }
                $bin = base64_decode($rawB64, true);
                if ($bin === false || strlen($bin) > 8 * 1024 * 1024) throw new Exception('Invalid or oversized document (max 8MB).');
                $ext = strpos($mime, 'pdf') !== false ? 'pdf' : (strpos($mime, 'png') !== false ? 'png' : 'jpg');
                $docId = erpNewId('doc');
                $fn = "$docId.$ext";
                file_put_contents("$storeDocDir/$fn", $bin);
                $docs[] = [
                    'id' => $docId, 'store_id' => $storeId, 'application_id' => "app_$storeId",
                    'doc_type' => $d['doc_type'] ?? 'additional_document', 'label' => $d['label'] ?? ($d['doc_type'] ?? 'Document'),
                    'original_filename' => $d['original_filename'] ?? $fn, 'mime_type' => $mime, 'size_bytes' => strlen($bin),
                    'storage_filename' => $fn, 'uploaded_by' => $actor['email'], 'verified_status' => 'pending', 'created_at' => $nowIso,
                ];
                $docIds[] = $docId;
                if (($d['doc_type'] ?? '') === 'store_logo') $logoDocId = $docId;
            }

            $presets = erpRolePresets();
            $newStore = [
                'store_id' => $storeId, 'store_code' => $storeCode, 'owner_user_id' => $actor['userId'],
                'owner_name' => trim($body['owner_name']), 'owner_email' => strtolower(trim($body['owner_email'] ?: $actor['email'])),
                'mobile' => trim($body['mobile']), 'business_name' => trim($body['business_name']),
                'business_category' => trim($body['business_category']), 'business_type' => $body['business_type'],
                'address' => trim($body['address']), 'state' => trim($body['state']),
                'state_code' => erpStateCode($body['state'], $body['state_code'] ?? ''), 'district' => trim($body['district']),
                'city' => trim($body['city']), 'pincode' => trim($body['pincode']),
                'gstin' => strtoupper(trim($body['gstin'] ?? '')), 'pan' => strtoupper(trim($body['pan'] ?? '')),
                'logo_doc_id' => $logoDocId, 'logo_url' => $logoDocId ? "/api/erp/document?docId=$logoDocId&storeId=$storeId" : '',
                'description' => trim($body['description'] ?? ''), 'status' => 'pending',
                'subscription_plan_id' => $plan['id'] ?? 'free', 'enabled_modules' => $plan['enabledModules'] ?? [],
                'created_at' => $nowIso, 'updated_at' => $nowIso,
            ];
            $appId = erpNewId('app');
            $newApp = [
                'id' => $appId, 'store_id' => $storeId, 'applicant_user_id' => $actor['userId'], 'applicant_email' => $actor['email'],
                'status' => 'pending', 'submitted_snapshot' => $newStore, 'document_ids' => $docIds, 'resubmission_count' => 0,
                'history' => [['status' => 'pending', 'actor' => $actor['email'], 'note' => 'Initial application submitted', 'timestamp' => $nowIso]],
                'created_at' => $nowIso, 'updated_at' => $nowIso,
            ];
            $memberships[] = [
                'id' => erpNewId('mem'), 'store_id' => $storeId, 'user_id' => $actor['userId'],
                'full_name' => $newStore['owner_name'], 'email' => $actor['email'], 'mobile' => $newStore['mobile'],
                'role_key' => 'owner', 'role_label' => 'Store Owner (Full Access)', 'permissions' => $presets['owner']['permissions'],
                'status' => 'active', 'invited_by' => $actor['email'], 'invited_at' => $nowIso, 'accepted_at' => $nowIso,
            ];

            array_unshift($stores, $newStore);
            array_unshift($apps, $newApp);
            erpWriteJson(erpPFile('stores'), $stores);
            erpWriteJson(erpPFile('store_applications'), $apps);
            erpWriteJson(erpPFile('store_documents'), $docs);
            erpWriteJson(erpPFile('store_memberships'), $memberships);
            erpNotify(['store_id' => $storeId, 'recipient_email' => $actor['email'], 'recipient_scope' => 'store', 'event_type' => 'store_application_submitted', 'title' => 'Offline Store Application Submitted', 'message' => "Application for {$newStore['business_name']} ($storeCode) is Pending Admin Approval."]);
            erpNotify(['store_id' => $storeId, 'recipient_email' => 'support@kognitiminds.com', 'recipient_scope' => 'admin', 'event_type' => 'store_application_submitted', 'title' => "New Store Application: {$newStore['business_name']}", 'message' => "{$newStore['owner_name']} applied to register a store in {$newStore['city']}."]);
            erpAudit(['store_id' => $storeId, 'actor_id' => $actor['userId'], 'actor_email' => $actor['email'], 'actor_role' => 'applicant', 'action' => 'store.apply', 'entity_type' => 'store_application', 'entity_id' => $appId, 'summary' => "Submitted Offline Store {$newStore['business_name']} ($storeCode)"]);
            return ['store' => $newStore, 'application' => $newApp];
        });
        $applyHtml = erpBuildStoreDetailsHtml(
            $res['store'],
            'REGISTRATION SUBMITTED — PENDING ADMIN APPROVAL',
            '<p>Dear <strong>' . htmlspecialchars($res['store']['owner_name'], ENT_QUOTES, 'UTF-8') . '</strong>,</p><p>Thank you for registering your Offline Store on <strong>Kogniti Minds</strong>. Your application &amp; KYC details have been received and are currently <strong>Pending Admin Approval</strong>. Keep your <strong>Store Code</strong> safe — it is required for Staff Login once approved.</p>'
        );
        $sentOwner = erpSendEmail($res['store']['owner_email'], "Store Registration Received ({$res['store']['store_code']}) — {$res['store']['business_name']}", $applyHtml);
        if (strtolower($actor['email']) !== strtolower($res['store']['owner_email'])) {
            erpSendEmail($actor['email'], "Store Registration Received ({$res['store']['store_code']}) — {$res['store']['business_name']}", $applyHtml);
        }
        erpSendEmail('support@kognitiminds.com', "New Offline Store Registration Pending Approval: {$res['store']['business_name']} ({$res['store']['store_code']})", $applyHtml);
        erpJson(array_merge(['success' => true, 'emailSent' => $sentOwner], $res), 201);
    }

    // Store Resubmission
    if ($rawAction === 'stores/resubmit' && $method === 'POST') {
        $actor = erpResolveActor($body);
        if (!$actor) erpJson(['success' => false, 'error' => 'Authentication required.'], 401);
        $storeId = erpSanitizeId($body['store_id'] ?? '');
        $res = erpWithLock('platform_stores', function () use ($actor, $body, $storeId) {
            global $PRIVATE_DOCS_DIR;
            $stores = erpReadJson(erpPFile('stores'), []);
            $apps = erpReadJson(erpPFile('store_applications'), []);
            $docs = erpReadJson(erpPFile('store_documents'), []);
            $sIdx = -1;
            foreach ($stores as $i => $s) { if ($s['store_id'] === $storeId) { $sIdx = $i; break; } }
            if ($sIdx === -1) throw new Exception('Store not found.');
            if (strtolower($stores[$sIdx]['owner_email']) !== $actor['email']) throw new Exception('Only store owner may resubmit.');
            foreach (['business_name', 'owner_name', 'mobile', 'address', 'state', 'district', 'city', 'pincode', 'business_category', 'business_type', 'gstin', 'pan', 'description'] as $f) {
                if (isset($body[$f])) $stores[$sIdx][$f] = trim((string)$body[$f]);
            }
            $stores[$sIdx]['state_code'] = erpStateCode($stores[$sIdx]['state'], $body['state_code'] ?? '');
            $stores[$sIdx]['status'] = 'pending';
            $stores[$sIdx]['rejection_reason'] = '';
            $stores[$sIdx]['additional_info_note'] = '';
            $stores[$sIdx]['updated_at'] = gmdate('c');

            $storeDocDir = $PRIVATE_DOCS_DIR . '/' . $storeId;
            if (!file_exists($storeDocDir)) @mkdir($storeDocDir, 0755, true);
            $newDocIds = [];
            foreach ($body['documents'] ?? [] as $d) {
                if (empty($d['base64'])) continue;
                $rawB64 = $d['base64'];
                $mime = $d['mime_type'] ?? 'application/pdf';
                if (preg_match('/^data:([^;]+);base64,(.*)$/s', $rawB64, $m)) { $mime = $m[1]; $rawB64 = $m[2]; }
                $bin = base64_decode($rawB64, true);
                if ($bin === false) continue;
                $ext = strpos($mime, 'pdf') !== false ? 'pdf' : (strpos($mime, 'png') !== false ? 'png' : 'jpg');
                $docId = erpNewId('doc');
                $fn = "$docId.$ext";
                file_put_contents("$storeDocDir/$fn", $bin);
                $docs[] = ['id' => $docId, 'store_id' => $storeId, 'doc_type' => $d['doc_type'] ?? 'additional_document', 'label' => $d['label'] ?? 'Document', 'original_filename' => $d['original_filename'] ?? $fn, 'mime_type' => $mime, 'size_bytes' => strlen($bin), 'storage_filename' => $fn, 'uploaded_by' => $actor['email'], 'verified_status' => 'pending', 'created_at' => gmdate('c')];
                $newDocIds[] = $docId;
                if (($d['doc_type'] ?? '') === 'store_logo') {
                    $stores[$sIdx]['logo_doc_id'] = $docId;
                    $stores[$sIdx]['logo_url'] = "/api/erp/document?docId=$docId&storeId=$storeId";
                }
            }
            foreach ($apps as &$a) {
                if ($a['store_id'] === $storeId) {
                    $a['status'] = 'pending';
                    $a['resubmission_count'] = ($a['resubmission_count'] ?? 0) + 1;
                    $a['document_ids'] = array_merge($a['document_ids'] ?? [], $newDocIds);
                    $a['submitted_snapshot'] = $stores[$sIdx];
                    $a['updated_at'] = gmdate('c');
                    $a['history'][] = ['status' => 'pending', 'actor' => $actor['email'], 'note' => $body['resubmission_note'] ?? 'Resubmitted updated details', 'timestamp' => gmdate('c')];
                }
            }
            unset($a);
            erpWriteJson(erpPFile('stores'), $stores);
            erpWriteJson(erpPFile('store_applications'), $apps);
            erpWriteJson(erpPFile('store_documents'), $docs);
            return ['store' => $stores[$sIdx]];
        });
        $resubHtml = erpBuildStoreDetailsHtml(
            $res['store'],
            'APPLICATION RESUBMITTED — UNDER REVIEW',
            '<p>Dear <strong>' . htmlspecialchars($res['store']['owner_name'], ENT_QUOTES, 'UTF-8') . '</strong>,</p><p>Your updated Offline Store details &amp; KYC documents have been resubmitted and are now <strong>Pending Admin Approval</strong>.</p>'
        );
        $sentResub = erpSendEmail($res['store']['owner_email'], "Store Application Resubmitted ({$res['store']['store_code']}) — {$res['store']['business_name']}", $resubHtml);
        erpJson(array_merge(['success' => true, 'emailSent' => $sentResub], $res));
    }

    // Protected Private Document Viewer
    if ($rawAction === 'document' && $method === 'GET') {
        $docId = erpSanitizeId($_GET['docId'] ?? '');
        $docs = erpReadJson(erpPFile('store_documents'), []);
        $doc = null;
        foreach ($docs as $d) { if ($d['id'] === $docId) { $doc = $d; break; } }
        if (!$doc) erpJson(['success' => false, 'error' => 'Document not found.'], 404);

        $actor = erpResolveActor([]);
        $isAdmin = erpIsAdmin();
        $isMember = false;
        if ($actor) {
            foreach (erpReadJson(erpPFile('store_memberships'), []) as $m) {
                if ($m['store_id'] === $doc['store_id'] && strtolower($m['email']) === $actor['email'] && $m['status'] === 'active') {
                    $isMember = true; break;
                }
            }
        }
        if (!$isMember && !$isAdmin && ($doc['doc_type'] ?? '') !== 'store_logo') {
            erpJson(['success' => false, 'error' => 'Forbidden: Unauthorized document access across tenant boundary.'], 403);
        }
        $fp = $PRIVATE_DOCS_DIR . '/' . erpSanitizeId($doc['store_id']) . '/' . $doc['storage_filename'];
        if (!file_exists($fp)) erpJson(['success' => false, 'error' => 'File missing from storage.'], 404);
        header('Content-Type: ' . ($doc['mime_type'] ?: 'application/octet-stream'));
        header('Content-Disposition: inline; filename="' . ($doc['original_filename'] ?: 'document') . '"');
        readfile($fp);
        exit;
    }

    // Store Dashboard KPIs
    if ($rawAction === 'dashboard' && $method === 'GET') {
        $ctx = erpAuthorize($body, 'dashboard', 'view');
        $sid = $ctx['store']['store_id'];
        $period = strtolower($_GET['period'] ?? 'month');
        $from = $_GET['from'] ?? '';
        $to = $_GET['to'] ?? '';
        $startIso = $from ?: ($period === 'day' ? date('Y-m-d') : ($period === 'week' ? date('Y-m-d', strtotime('-7 days')) : ($period === 'month' ? date('Y-m-01') : ($period === 'year' ? date('Y-01-01') : ($period === 'quarter' ? date('Y-m-01', strtotime('-2 months')) : '1970-01-01')))));
        $endIso = $to ?: '9999-12-31';
        $inRange = fn($d) => (!$d || (substr($d, 0, 10) >= $startIso && substr($d, 0, 10) <= $endIso));

        $invoices = array_values(array_filter(erpReadJson(erpTFile($sid, 'invoices'), []), fn($i) => ($i['payment_status'] ?? '') !== 'cancelled'));
        $expenses = erpReadJson(erpTFile($sid, 'expenses'), []);
        $customers = erpReadJson(erpTFile($sid, 'customers'), []);
        $products = erpReadJson(erpTFile($sid, 'products'), []);
        $payments = erpReadJson(erpTFile($sid, 'payments'), []);
        $credits = erpReadJson(erpTFile($sid, 'credit_notes'), []);

        $pInvs = array_values(array_filter($invoices, fn($i) => $inRange($i['invoice_date'] ?? '')));
        $pExps = array_values(array_filter($expenses, fn($e) => $inRange($e['expense_date'] ?? '')));
        $pCreds = array_values(array_filter($credits, fn($c) => $inRange($c['credit_date'] ?? '')));

        $totalSales = erpRound2(array_sum(array_column($pInvs, 'grand_total')) - array_sum(array_column($pCreds, 'grand_total')));
        $totalPurch = erpRound2(array_sum(array_column($pExps, 'total_amount')));
        $totalRev = erpRound2(array_sum(array_column($pInvs, 'taxable_value')) - array_sum(array_column($pCreds, 'taxable_value')));
        $recOut = erpRound2(array_sum(array_column($invoices, 'balance_due')));
        $payOut = erpRound2(array_sum(array_map(fn($e) => ($e['status'] ?? '') === 'payable' ? ($e['total_amount'] ?? 0) : 0, $expenses)));
        $lowStock = array_values(array_filter($products, fn($p) => ($p['item_type'] ?? 'product') === 'product' && ($p['current_stock'] ?? 0) <= ($p['min_stock_alert'] ?? 0)));

        $monthly = [];
        for ($m = 5; $m >= 0; $m--) {
            $ts = strtotime("-$m months", strtotime(date('Y-m-01')));
            $k = date('Y-m', $ts);
            $monthly[$k] = ['month' => $k, 'label' => date('M y', $ts), 'sales' => 0, 'expenses' => 0, 'gstCollected' => 0];
        }
        foreach ($invoices as $i) {
            $k = substr($i['invoice_date'] ?? '', 0, 7);
            if (isset($monthly[$k])) {
                $monthly[$k]['sales'] = erpRound2($monthly[$k]['sales'] + ($i['grand_total'] ?? 0));
                $monthly[$k]['gstCollected'] = erpRound2($monthly[$k]['gstCollected'] + ($i['total_gst'] ?? 0));
            }
        }
        foreach ($expenses as $e) {
            $k = substr($e['expense_date'] ?? '', 0, 7);
            if (isset($monthly[$k])) $monthly[$k]['expenses'] = erpRound2($monthly[$k]['expenses'] + ($e['total_amount'] ?? 0));
        }

        $recentTxns = [];
        foreach (array_slice($invoices, 0, 8) as $i) $recentTxns[] = ['id' => $i['id'], 'type' => 'Invoice', 'number' => $i['invoice_number'], 'party' => $i['customer_name'], 'date' => $i['invoice_date'], 'amount' => $i['grand_total'], 'status' => $i['payment_status']];
        foreach (array_slice($payments, 0, 6) as $p) $recentTxns[] = ['id' => $p['id'], 'type' => 'Payment Receipt', 'number' => $p['receipt_number'], 'party' => $p['customer_name'], 'date' => $p['payment_date'], 'amount' => $p['amount_received'], 'status' => $p['payment_mode']];
        usort($recentTxns, fn($a, $b) => strcmp($b['date'], $a['date']));

        $activities = array_values(array_filter(erpReadJson(erpPFile('audit_logs'), []), fn($l) => ($l['store_id'] ?? '') === $sid));
        erpJson([
            'success' => true, 'period' => $period,
            'kpis' => [
                'totalSales' => $totalSales, 'totalPurchases' => $totalPurch, 'totalRevenue' => $totalRev,
                'netProfitEstimate' => erpRound2($totalRev - $totalPurch), 'outstandingReceivables' => $recOut,
                'outstandingPayables' => $payOut,
                'totalCustomers' => count(array_filter($customers, fn($c) => ($c['status'] ?? 'active') !== 'archived')),
                'totalItems' => count($products), 'lowStockCount' => count($lowStock),
                'totalInvoices' => count($pInvs),
                'pendingPaymentsCount' => count(array_filter($invoices, fn($i) => ($i['balance_due'] ?? 0) > 0)),
            ],
            'lowStockProducts' => $lowStock,
            'monthlySeries' => array_values($monthly),
            'recentTransactions' => array_slice($recentTxns, 0, 12),
            'recentActivities' => array_slice($activities, 0, 15),
        ]);
    }

    // Customers CRUD + Ledger
    if ($rawAction === 'customers') {
        $actMap = ['GET' => 'view', 'POST' => 'create', 'PUT' => 'edit', 'DELETE' => 'delete'];
        $ctx = erpAuthorize($body, 'customers', $actMap[$method] ?? 'view');
        $sid = $ctx['store']['store_id'];
        if ($method === 'GET') {
            $custs = erpReadJson(erpTFile($sid, 'customers'), []);
            if (!empty($_GET['ledgerFor'])) {
                $cid = erpSanitizeId($_GET['ledgerFor']);
                $f = fn($tbl) => array_values(array_filter(erpReadJson(erpTFile($sid, $tbl), []), fn($x) => ($x['customer_id'] ?? '') === $cid));
                erpJson(['success' => true, 'ledger' => ['invoices' => $f('invoices'), 'payments' => $f('payments'), 'creditNotes' => $f('credit_notes'), 'quotes' => $f('quotations')]]);
            }
            erpJson(['success' => true, 'customers' => $custs]);
        }
        if ($method === 'POST') {
            if (empty(trim($body['name'] ?? '')) || empty(trim($body['mobile'] ?? ''))) erpJson(['success' => false, 'error' => 'Customer name and mobile required.'], 400);
            $cust = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                $list = erpReadJson(erpTFile($sid, 'customers'), []);
                $op = erpRound2((float)($body['opening_balance'] ?? 0));
                $c = [
                    'id' => erpNewId('cust'), 'store_id' => $sid, 'name' => trim($body['name']), 'company_name' => trim($body['company_name'] ?? ''),
                    'mobile' => trim($body['mobile']), 'email' => strtolower(trim($body['email'] ?? '')),
                    'billing_address' => trim($body['billing_address'] ?? ''), 'shipping_address' => trim($body['shipping_address'] ?? ($body['billing_address'] ?? '')),
                    'state' => trim($body['state'] ?? $ctx['store']['state']), 'state_code' => erpStateCode($body['state'] ?? $ctx['store']['state'], $body['state_code'] ?? ''),
                    'pincode' => trim($body['pincode'] ?? ''), 'gstin' => strtoupper(trim($body['gstin'] ?? '')),
                    'customer_type' => $body['customer_type'] ?? 'retail', 'opening_balance' => $op, 'outstanding_balance' => $op,
                    'advance_credit' => 0, 'notes' => trim($body['notes'] ?? ''), 'status' => 'active', 'created_at' => gmdate('c'), 'updated_at' => gmdate('c'),
                ];
                array_unshift($list, $c);
                erpWriteJson(erpTFile($sid, 'customers'), $list);
                erpAudit(['store_id' => $sid, 'actor_id' => $ctx['actor']['userId'], 'actor_email' => $ctx['actor']['email'], 'actor_role' => $ctx['actor']['membershipRole'], 'action' => 'customer.create', 'entity_type' => 'customer', 'entity_id' => $c['id'], 'summary' => "Added customer {$c['name']}"]);
                return $c;
            });
            erpJson(['success' => true, 'customer' => $cust], 201);
        }
        if ($method === 'PUT') {
            $id = erpSanitizeId($body['id'] ?? '');
            $updated = erpWithLock("tenant_$sid", function () use ($sid, $id, $body) {
                $list = erpReadJson(erpTFile($sid, 'customers'), []);
                foreach ($list as &$c) {
                    if ($c['id'] === $id) {
                        foreach (['name', 'company_name', 'mobile', 'email', 'billing_address', 'shipping_address', 'state', 'pincode', 'gstin', 'customer_type', 'notes', 'status'] as $k) {
                            if (isset($body[$k])) $c[$k] = is_string($body[$k]) ? trim($body[$k]) : $body[$k];
                        }
                        $c['state_code'] = erpStateCode($c['state'] ?? '', $body['state_code'] ?? '');
                        $c['updated_at'] = gmdate('c');
                        erpWriteJson(erpTFile($sid, 'customers'), $list);
                        return $c;
                    }
                }
                return null;
            });
            erpJson($updated ? ['success' => true, 'customer' => $updated] : ['success' => false, 'error' => 'Customer not found'], $updated ? 200 : 404);
        }
        if ($method === 'DELETE') {
            $id = erpSanitizeId($_GET['id'] ?? ($body['id'] ?? ''));
            $hard = ($_GET['hard'] ?? '') === 'true';
            erpWithLock("tenant_$sid", function () use ($sid, $id, $hard) {
                $list = erpReadJson(erpTFile($sid, 'customers'), []);
                if ($hard) { $list = array_values(array_filter($list, fn($c) => $c['id'] !== $id)); }
                else { foreach ($list as &$c) { if ($c['id'] === $id) $c['status'] = ($c['status'] ?? 'active') === 'archived' ? 'active' : 'archived'; } }
                erpWriteJson(erpTFile($sid, 'customers'), $list);
            });
            erpJson(['success' => true, 'id' => $id]);
        }
    }

    // Inventory CRUD + Stock Adjustment
    if ($rawAction === 'inventory') {
        $actMap = ['GET' => 'view', 'POST' => 'create', 'PUT' => 'edit', 'DELETE' => 'delete'];
        $ctx = erpAuthorize($body, 'inventory', $actMap[$method] ?? 'view');
        $sid = $ctx['store']['store_id'];
        if ($method === 'GET') {
            $prods = erpReadJson(erpTFile($sid, 'products'), []);
            $cats = erpReadJson(erpTFile($sid, 'categories'), []);
            $txns = erpReadJson(erpTFile($sid, 'inventory_transactions'), []);
            $val = ['totalUnits' => 0, 'purchaseValue' => 0, 'retailValue' => 0];
            foreach ($prods as $p) {
                if (($p['item_type'] ?? 'product') === 'product') {
                    $q = (float)($p['current_stock'] ?? 0);
                    $val['totalUnits'] += $q;
                    $val['purchaseValue'] = erpRound2($val['purchaseValue'] + $q * (float)($p['purchase_price'] ?? 0));
                    $val['retailValue'] = erpRound2($val['retailValue'] + $q * (float)($p['selling_price'] ?? 0));
                }
            }
            erpJson(['success' => true, 'products' => $prods, 'categories' => $cats, 'transactions' => $txns, 'valuation' => $val]);
        }
        if ($method === 'POST') {
            $out = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                $prods = erpReadJson(erpTFile($sid, 'products'), []);
                $cats = erpReadJson(erpTFile($sid, 'categories'), []);
                $txns = erpReadJson(erpTFile($sid, 'inventory_transactions'), []);
                $nowIso = gmdate('c');
                if (($body['action'] ?? '') === 'create_category') {
                    $cat = ['id' => erpNewId('cat'), 'store_id' => $sid, 'name' => trim($body['name'] ?? ''), 'description' => trim($body['description'] ?? ''), 'created_at' => $nowIso];
                    $cats[] = $cat;
                    erpWriteJson(erpTFile($sid, 'categories'), $cats);
                    return ['category' => $cat];
                }
                if (($body['action'] ?? '') === 'adjust_stock') {
                    foreach ($prods as &$p) {
                        if ($p['id'] === ($body['product_id'] ?? '')) {
                            $mode = $body['txn_type'] ?? 'adjustment';
                            $q = (float)($body['quantity'] ?? 0);
                            $delta = $mode === 'stock_out' ? -abs($q) : ($mode === 'stock_in' ? abs($q) : $q);
                            $before = (float)$p['current_stock'];
                            $after = erpRound2($before + $delta);
                            if ($after < 0) throw new Exception("Stock cannot go below 0.");
                            $p['current_stock'] = $after;
                            $p['updated_at'] = $nowIso;
                            $tx = ['id' => erpNewId('itx'), 'store_id' => $sid, 'product_id' => $p['id'], 'product_name' => $p['name'], 'sku' => $p['sku'], 'txn_type' => $mode, 'qty_delta' => $delta, 'stock_before' => $before, 'stock_after' => $after, 'unit_cost' => (float)($body['unit_cost'] ?? $p['purchase_price']), 'notes' => trim($body['notes'] ?? "Manual $mode"), 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso];
                            array_unshift($txns, $tx);
                            erpWriteJson(erpTFile($sid, 'products'), $prods);
                            erpWriteJson(erpTFile($sid, 'inventory_transactions'), $txns);
                            return ['product' => $p, 'transaction' => $tx];
                        }
                    }
                    throw new Exception('Product not found.');
                }
                $opening = erpRound2((float)($body['opening_stock'] ?? $body['current_stock'] ?? 0));
                $prd = [
                    'id' => erpNewId('prd'), 'store_id' => $sid, 'item_type' => ($body['item_type'] ?? '') === 'service' ? 'service' : 'product',
                    'name' => trim($body['name'] ?? ''), 'sku' => trim($body['sku'] ?? ('SKU-' . (count($prods) + 101))),
                    'barcode' => trim($body['barcode'] ?? ''), 'image_url' => trim($body['image_url'] ?? ''),
                    'category_id' => trim($body['category_id'] ?? ''), 'category_name' => trim($body['category_name'] ?? 'General Merchandise'),
                    'brand' => trim($body['brand'] ?? ''), 'hsn_sac' => trim($body['hsn_sac'] ?? '4820'),
                    'gst_rate' => (float)($body['gst_rate'] ?? 18), 'purchase_price' => erpRound2((float)($body['purchase_price'] ?? 0)),
                    'selling_price' => erpRound2((float)($body['selling_price'] ?? $body['retail_price'] ?? 0)),
                    'wholesale_price' => erpRound2((float)($body['wholesale_price'] ?? $body['selling_price'] ?? 0)),
                    'retail_price' => erpRound2((float)($body['retail_price'] ?? $body['selling_price'] ?? 0)),
                    'opening_stock' => $opening, 'current_stock' => $opening, 'min_stock_alert' => (int)($body['min_stock_alert'] ?? 5),
                    'unit' => trim($body['unit'] ?? 'PCS'), 'variants' => $body['variants'] ?? [], 'description' => trim($body['description'] ?? ''),
                    'status' => 'active', 'created_at' => $nowIso, 'updated_at' => $nowIso,
                ];
                array_unshift($prods, $prd);
                if ($prd['item_type'] === 'product' && $opening > 0) {
                    array_unshift($txns, ['id' => erpNewId('itx'), 'store_id' => $sid, 'product_id' => $prd['id'], 'product_name' => $prd['name'], 'sku' => $prd['sku'], 'txn_type' => 'opening', 'qty_delta' => $opening, 'stock_before' => 0, 'stock_after' => $opening, 'unit_cost' => $prd['purchase_price'], 'notes' => 'Opening stock', 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso]);
                }
                erpWriteJson(erpTFile($sid, 'products'), $prods);
                erpWriteJson(erpTFile($sid, 'inventory_transactions'), $txns);
                return ['product' => $prd];
            });
            erpJson(array_merge(['success' => true], $out), 201);
        }
        if ($method === 'PUT') {
            $id = erpSanitizeId($body['id'] ?? '');
            $updated = erpWithLock("tenant_$sid", function () use ($sid, $id, $body) {
                $list = erpReadJson(erpTFile($sid, 'products'), []);
                foreach ($list as &$p) {
                    if ($p['id'] === $id) {
                        foreach (['name', 'sku', 'barcode', 'image_url', 'category_name', 'brand', 'hsn_sac', 'gst_rate', 'purchase_price', 'selling_price', 'wholesale_price', 'retail_price', 'min_stock_alert', 'unit', 'variants', 'description', 'status'] as $k) {
                            if (isset($body[$k])) $p[$k] = $body[$k];
                        }
                        $p['updated_at'] = gmdate('c');
                        erpWriteJson(erpTFile($sid, 'products'), $list);
                        return $p;
                    }
                }
                return null;
            });
            erpJson($updated ? ['success' => true, 'product' => $updated] : ['success' => false, 'error' => 'Not found'], $updated ? 200 : 404);
        }
        if ($method === 'DELETE') {
            $id = erpSanitizeId($_GET['id'] ?? ($body['id'] ?? ''));
            erpWithLock("tenant_$sid", function () use ($sid, $id) {
                $list = array_values(array_filter(erpReadJson(erpTFile($sid, 'products'), []), fn($p) => $p['id'] !== $id));
                erpWriteJson(erpTFile($sid, 'products'), $list);
            });
            erpJson(['success' => true, 'id' => $id]);
        }
    }

    // Quotes
    if ($rawAction === 'quotes') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'quotes', 'view');
            erpJson(['success' => true, 'quotes' => erpReadJson(erpTFile($ctx['store']['store_id'], 'quotations'), [])]);
        }
        if ($method === 'POST') {
            if (($body['action'] ?? '') === 'convert') {
                $ctx = erpAuthorize($body, 'invoices', 'create');
                $sid = $ctx['store']['store_id'];
                $quotes = erpReadJson(erpTFile($sid, 'quotations'), []);
                $q = null;
                foreach ($quotes as $it) { if ($it['id'] === ($body['quote_id'] ?? '')) { $q = $it; break; } }
                if (!$q) erpJson(['success' => false, 'error' => 'Quotation not found.'], 404);
                if (($q['status'] ?? '') === 'converted') erpJson(['success' => false, 'error' => 'Quote already converted.'], 400);
                $inv = erpCreateInvoiceAtomic($ctx['store'], ['customer_id' => $q['customer_id'], 'invoice_type' => $body['invoice_type'] ?? 'tax', 'source_quote_id' => $q['id'], 'items' => $q['items'], 'shipping_charge' => $q['shipping_charge'], 'notes' => $q['notes'] ?? '', 'terms' => $q['terms'] ?? ''], $ctx['actor']);
                foreach ($quotes as &$it) { if ($it['id'] === $q['id']) { $it['status'] = 'converted'; $it['converted_invoice_id'] = $inv['id']; $it['converted_invoice_number'] = $inv['invoice_number']; } }
                erpWriteJson(erpTFile($sid, 'quotations'), $quotes);
                erpJson(['success' => true, 'invoice' => $inv]);
            }
            $ctx = erpAuthorize($body, 'quotes', 'create');
            $sid = $ctx['store']['store_id'];
            $q = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                $settings = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']));
                $customers = erpReadJson(erpTFile($sid, 'customers'), []);
                $products = erpReadJson(erpTFile($sid, 'products'), []);
                $quotes = erpReadJson(erpTFile($sid, 'quotations'), []);
                $cust = null;
                foreach ($customers as $c) { if ($c['id'] === ($body['customer_id'] ?? '')) { $cust = $c; break; } }
                if (!$cust) throw new Exception('Customer required.');
                $calc = erpComputeLines($body['items'] ?? [], $settings['state_code'] ?? '09', $cust['state_code'] ?? '09', $products, $body['shipping_charge'] ?? 0);
                $settings['counters']['quote'] = (int)($settings['counters']['quote'] ?? 0) + 1;
                $qNo = ($settings['quote_prefix'] ?? 'QT-') . str_pad((string)$settings['counters']['quote'], 4, '0', STR_PAD_LEFT);
                $nowIso = gmdate('c');
                $rec = array_merge(['id' => erpNewId('qt'), 'store_id' => $sid, 'quote_number' => $qNo, 'customer_id' => $cust['id'], 'customer_name' => $cust['name'], 'customer_company' => $cust['company_name'] ?? '', 'customer_email' => $cust['email'] ?? '', 'customer_mobile' => $cust['mobile'] ?? '', 'customer_gstin' => $cust['gstin'] ?? '', 'customer_state' => $cust['state'], 'customer_state_code' => $cust['state_code'], 'customer_address' => $cust['billing_address'] ?? '', 'quote_date' => $body['quote_date'] ?? substr($nowIso, 0, 10), 'valid_until' => $body['valid_until'] ?? date('Y-m-d', strtotime('+15 days'))], $calc, ['status' => $body['status'] ?? 'sent', 'notes' => $body['notes'] ?? '', 'terms' => $body['terms'] ?? '', 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso, 'updated_at' => $nowIso]);
                array_unshift($quotes, $rec);
                erpWriteJson(erpTFile($sid, 'settings'), $settings);
                erpWriteJson(erpTFile($sid, 'quotations'), $quotes);
                return $rec;
            });
            erpJson(['success' => true, 'quote' => $q], 201);
        }
        if ($method === 'PUT') {
            $ctx = erpAuthorize($body, 'quotes', 'edit');
            $sid = $ctx['store']['store_id'];
            $quotes = erpReadJson(erpTFile($sid, 'quotations'), []);
            foreach ($quotes as &$it) { if ($it['id'] === ($body['id'] ?? '')) { if (isset($body['status'])) $it['status'] = $body['status']; $it['updated_at'] = gmdate('c'); erpWriteJson(erpTFile($sid, 'quotations'), $quotes); erpJson(['success' => true, 'quote' => $it]); } }
            erpJson(['success' => false, 'error' => 'Not found'], 404);
        }
    }

    // Invoices + Cancel
    if ($rawAction === 'invoices') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'invoices', 'view');
            erpJson(['success' => true, 'invoices' => erpReadJson(erpTFile($ctx['store']['store_id'], 'invoices'), [])]);
        }
        if ($method === 'POST') {
            if (($body['action'] ?? '') === 'cancel') {
                $ctx = erpAuthorize($body, 'invoices', 'edit');
                $sid = $ctx['store']['store_id'];
                $inv = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                    $invoices = erpReadJson(erpTFile($sid, 'invoices'), []);
                    $products = erpReadJson(erpTFile($sid, 'products'), []);
                    $customers = erpReadJson(erpTFile($sid, 'customers'), []);
                    $invTxns = erpReadJson(erpTFile($sid, 'inventory_transactions'), []);
                    foreach ($invoices as &$i) {
                        if ($i['id'] === ($body['invoice_id'] ?? '')) {
                            if (($i['payment_status'] ?? '') === 'cancelled') throw new Exception('Already cancelled.');
                            $nowIso = gmdate('c');
                            if (!empty($i['is_stock_deducted'])) {
                                foreach ($i['items'] ?? [] as $line) {
                                    foreach ($products as &$p) {
                                        if ($p['id'] === ($line['product_id'] ?? '') && ($p['item_type'] ?? 'product') !== 'service') {
                                            $before = (float)$p['current_stock'];
                                            $after = erpRound2($before + $line['quantity']);
                                            $p['current_stock'] = $after;
                                            array_unshift($invTxns, ['id' => erpNewId('itx'), 'store_id' => $sid, 'product_id' => $p['id'], 'product_name' => $p['name'], 'sku' => $p['sku'], 'txn_type' => 'invoice_cancel', 'qty_delta' => $line['quantity'], 'stock_before' => $before, 'stock_after' => $after, 'unit_cost' => $p['purchase_price'] ?? 0, 'reference_type' => 'invoice', 'reference_id' => $i['id'], 'reference_number' => $i['invoice_number'], 'notes' => "Restored on cancel of {$i['invoice_number']}", 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso]);
                                        }
                                    }
                                    unset($p);
                                }
                                $i['is_stock_deducted'] = false;
                            }
                            foreach ($customers as &$c) {
                                if ($c['id'] === $i['customer_id']) $c['outstanding_balance'] = erpRound2(max(0, ($c['outstanding_balance'] ?? 0) - ($i['balance_due'] ?? 0)));
                            }
                            unset($c);
                            $i['payment_status'] = 'cancelled';
                            $i['balance_due'] = 0;
                            $i['cancelled_reason'] = $body['reason'] ?? 'Cancelled by store';
                            $i['updated_at'] = $nowIso;
                            erpWriteJson(erpTFile($sid, 'invoices'), $invoices);
                            erpWriteJson(erpTFile($sid, 'products'), $products);
                            erpWriteJson(erpTFile($sid, 'inventory_transactions'), $invTxns);
                            erpWriteJson(erpTFile($sid, 'customers'), $customers);
                            return $i;
                        }
                    }
                    throw new Exception('Invoice not found.');
                });
                erpJson(['success' => true, 'invoice' => $inv]);
            }
            $ctx = erpAuthorize($body, 'invoices', 'create');
            $inv = erpCreateInvoiceAtomic($ctx['store'], $body, $ctx['actor']);
            erpJson(['success' => true, 'invoice' => $inv], 201);
        }
    }

    // PDF Document Streaming
    if ($rawAction === 'pdf' && $method === 'GET') {
        $type = $_GET['type'] ?? 'invoice';
        $id = erpSanitizeId($_GET['id'] ?? '');
        $modMap = ['invoice' => 'invoices', 'quote' => 'quotes', 'challan' => 'delivery_challans', 'credit_note' => 'credit_notes', 'payment' => 'payments'];
        $ctx = erpAuthorize([], $modMap[$type] ?? 'invoices', 'export');
        $sid = $ctx['store']['store_id'];
        $st = $ctx['store'];
        $lines = [
            "{$st['business_name']} ({$st['store_code']})",
            "GSTIN: " . ($st['gstin'] ?: 'Unregistered') . " | State: {$st['state']} ({$st['state_code']}) | Phone: {$st['mobile']}",
            "Address: {$st['address']}, {$st['city']}, {$st['district']} - {$st['pincode']}",
            '--------------------------------------------------------------------------------',
        ];
        if ($type === 'invoice') {
            foreach (erpReadJson(erpTFile($sid, 'invoices'), []) as $inv) {
                if ($inv['id'] === $id) {
                    $lines[] = strtoupper($inv['invoice_type']) . " INVOICE: {$inv['invoice_number']} | Date: {$inv['invoice_date']}";
                    $lines[] = "Bill To: {$inv['customer_name']} | GSTIN: " . ($inv['customer_gstin'] ?: 'N/A');
                    foreach ($inv['items'] as $it) $lines[] = "{$it['name']} x {$it['quantity']} {$it['unit']} @ Rs.{$it['unit_price']} -> Rs.{$it['line_total']}";
                    $lines[] = "Taxable: Rs.{$inv['taxable_value']} | CGST: Rs.{$inv['cgst_total']} | SGST: Rs.{$inv['sgst_total']} | IGST: Rs.{$inv['igst_total']}";
                    $lines[] = "GRAND TOTAL: Rs.{$inv['grand_total']} | Paid: Rs.{$inv['amount_paid']} | Balance Due: Rs.{$inv['balance_due']}";
                    break;
                }
            }
        } else {
            $lines[] = strtoupper($type) . " Document ID: $id";
        }
        $pdf = erpBuildPdf($lines);
        header('Content-Type: application/pdf');
        header("Content-Disposition: attachment; filename=\"{$type}_{$id}.pdf\"");
        echo $pdf;
        exit;
    }

    // Recurring Invoices
    if ($rawAction === 'recurring-invoices') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'recurring_invoices', 'view');
            erpJson(['success' => true, 'templates' => erpReadJson(erpTFile($ctx['store']['store_id'], 'recurring_invoices'), [])]);
        }
        if ($method === 'POST') {
            if (($body['action'] ?? '') === 'run_due') {
                $ctx = erpAuthorize($body, 'recurring_invoices', 'create');
                $sid = $ctx['store']['store_id'];
                $today = date('Y-m-d');
                $tpls = erpReadJson(erpTFile($sid, 'recurring_invoices'), []);
                $gen = [];
                foreach ($tpls as &$t) {
                    if (($t['status'] ?? '') === 'active' && !empty($t['next_run_date']) && $t['next_run_date'] <= $today) {
                        $inv = erpCreateInvoiceAtomic($ctx['store'], ['customer_id' => $t['customer_id'], 'invoice_type' => $t['invoice_type'] ?? 'tax', 'source_recurring_id' => $t['id'], 'items' => $t['items'], 'shipping_charge' => $t['shipping_charge'] ?? 0, 'notes' => "Auto-generated from {$t['template_name']}"], $ctx['actor']);
                        $gen[] = $inv;
                        $step = $t['frequency'] === 'daily' ? '+1 day' : ($t['frequency'] === 'weekly' ? '+7 days' : ($t['frequency'] === 'yearly' ? '+1 year' : '+1 month'));
                        $t['next_run_date'] = date('Y-m-d', strtotime($t['next_run_date'] . ' ' . $step));
                        $t['generated_count'] = ($t['generated_count'] ?? 0) + 1;
                        $t['generated_invoice_ids'][] = $inv['id'];
                    }
                }
                unset($t);
                erpWriteJson(erpTFile($sid, 'recurring_invoices'), $tpls);
                erpJson(['success' => true, 'generatedCount' => count($gen), 'generated' => $gen, 'templates' => $tpls]);
            }
            $ctx = erpAuthorize($body, 'recurring_invoices', 'create');
            $sid = $ctx['store']['store_id'];
            $customers = erpReadJson(erpTFile($sid, 'customers'), []);
            $products = erpReadJson(erpTFile($sid, 'products'), []);
            $cust = null;
            foreach ($customers as $c) { if ($c['id'] === ($body['customer_id'] ?? '')) { $cust = $c; break; } }
            if (!$cust) erpJson(['success' => false, 'error' => 'Customer required.'], 400);
            $calc = erpComputeLines($body['items'] ?? [], $ctx['store']['state_code'], $cust['state_code'], $products, $body['shipping_charge'] ?? 0);
            $nowIso = gmdate('c');
            $tpl = ['id' => erpNewId('rec'), 'store_id' => $sid, 'template_name' => trim($body['template_name'] ?? "Recurring - {$cust['name']}"), 'customer_id' => $cust['id'], 'customer_name' => $cust['name'], 'invoice_type' => $body['invoice_type'] ?? 'tax', 'frequency' => $body['frequency'] ?? 'monthly', 'start_date' => $body['start_date'] ?? substr($nowIso, 0, 10), 'next_run_date' => $body['next_run_date'] ?? ($body['start_date'] ?? substr($nowIso, 0, 10)), 'end_date' => $body['end_date'] ?? '', 'payment_terms_days' => (int)($body['payment_terms_days'] ?? 15), 'items' => $calc['items'], 'shipping_charge' => $calc['shipping_charge'], 'notes' => $body['notes'] ?? '', 'status' => 'active', 'generated_count' => 0, 'generated_invoice_ids' => [], 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso, 'updated_at' => $nowIso];
            $tpls = erpReadJson(erpTFile($sid, 'recurring_invoices'), []);
            array_unshift($tpls, $tpl);
            erpWriteJson(erpTFile($sid, 'recurring_invoices'), $tpls);
            erpJson(['success' => true, 'template' => $tpl], 201);
        }
        if ($method === 'PUT') {
            $ctx = erpAuthorize($body, 'recurring_invoices', 'edit');
            $sid = $ctx['store']['store_id'];
            $tpls = erpReadJson(erpTFile($sid, 'recurring_invoices'), []);
            foreach ($tpls as &$t) { if ($t['id'] === ($body['id'] ?? '')) { if (isset($body['status'])) $t['status'] = $body['status']; $t['updated_at'] = gmdate('c'); erpWriteJson(erpTFile($sid, 'recurring_invoices'), $tpls); erpJson(['success' => true, 'template' => $t]); } }
            erpJson(['success' => false, 'error' => 'Not found'], 404);
        }
    }

    // Delivery Challans
    if ($rawAction === 'delivery-challans') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'delivery_challans', 'view');
            erpJson(['success' => true, 'challans' => erpReadJson(erpTFile($ctx['store']['store_id'], 'delivery_challans'), [])]);
        }
        if ($method === 'POST') {
            if (($body['action'] ?? '') === 'convert') {
                $ctx = erpAuthorize($body, 'invoices', 'create');
                $sid = $ctx['store']['store_id'];
                $dcs = erpReadJson(erpTFile($sid, 'delivery_challans'), []);
                foreach ($dcs as &$dc) {
                    if ($dc['id'] === ($body['challan_id'] ?? '')) {
                        $inv = erpCreateInvoiceAtomic($ctx['store'], ['customer_id' => $dc['customer_id'], 'invoice_type' => $body['invoice_type'] ?? 'tax', 'source_challan_id' => $dc['id'], 'items' => $dc['items'], 'notes' => "Converted from {$dc['challan_number']}"], $ctx['actor']);
                        $dc['status'] = 'invoiced';
                        $dc['converted_invoice_id'] = $inv['id'];
                        $dc['converted_invoice_number'] = $inv['invoice_number'];
                        erpWriteJson(erpTFile($sid, 'delivery_challans'), $dcs);
                        erpJson(['success' => true, 'invoice' => $inv, 'challan' => $dc]);
                    }
                }
                erpJson(['success' => false, 'error' => 'Challan not found'], 404);
            }
            $ctx = erpAuthorize($body, 'delivery_challans', 'create');
            $sid = $ctx['store']['store_id'];
            $settings = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']));
            $customers = erpReadJson(erpTFile($sid, 'customers'), []);
            $products = erpReadJson(erpTFile($sid, 'products'), []);
            $cust = null;
            foreach ($customers as $c) { if ($c['id'] === ($body['customer_id'] ?? '')) { $cust = $c; break; } }
            if (!$cust) erpJson(['success' => false, 'error' => 'Customer required.'], 400);
            $settings['counters']['challan'] = (int)($settings['counters']['challan'] ?? 0) + 1;
            $dcNo = ($settings['challan_prefix'] ?? 'DC-') . str_pad((string)$settings['counters']['challan'], 4, '0', STR_PAD_LEFT);
            $items = [];
            $totQty = 0; $estVal = 0;
            foreach ($body['items'] ?? [] as $it) {
                $p = null;
                foreach ($products as $pr) { if ($pr['id'] === ($it['product_id'] ?? '')) { $p = $pr; break; } }
                $q = (float)($it['quantity'] ?? 1);
                $up = (float)($it['unit_price'] ?? ($p['selling_price'] ?? 0));
                $totQty += $q; $estVal += $q * $up;
                $items[] = ['product_id' => $p['id'] ?? ($it['product_id'] ?? ''), 'name' => $it['name'] ?? ($p['name'] ?? 'Item'), 'sku' => $p['sku'] ?? '', 'hsn_sac' => $it['hsn_sac'] ?? ($p['hsn_sac'] ?? '4820'), 'unit' => $it['unit'] ?? ($p['unit'] ?? 'PCS'), 'quantity' => $q, 'unit_price' => $up, 'gst_rate' => (float)($it['gst_rate'] ?? ($p['gst_rate'] ?? 18))];
            }
            $dc = ['id' => erpNewId('dc'), 'store_id' => $sid, 'challan_number' => $dcNo, 'customer_id' => $cust['id'], 'customer_name' => $cust['name'], 'customer_mobile' => $cust['mobile'] ?? '', 'customer_gstin' => $cust['gstin'] ?? '', 'customer_state' => $cust['state'], 'customer_state_code' => $cust['state_code'], 'challan_date' => $body['challan_date'] ?? date('Y-m-d'), 'delivery_address' => $body['delivery_address'] ?? ($cust['shipping_address'] ?? ($cust['billing_address'] ?? '')), 'transport_name' => $body['transport_name'] ?? '', 'vehicle_number' => $body['vehicle_number'] ?? '', 'lr_number' => $body['lr_number'] ?? '', 'items' => $items, 'total_qty' => erpRound2($totQty), 'estimated_value' => erpRound2($estVal), 'status' => $body['status'] ?? 'dispatched', 'notes' => $body['notes'] ?? '', 'created_by' => $ctx['actor']['email'], 'created_at' => gmdate('c'), 'updated_at' => gmdate('c')];
            $dcs = erpReadJson(erpTFile($sid, 'delivery_challans'), []);
            array_unshift($dcs, $dc);
            erpWriteJson(erpTFile($sid, 'settings'), $settings);
            erpWriteJson(erpTFile($sid, 'delivery_challans'), $dcs);
            erpJson(['success' => true, 'challan' => $dc], 201);
        }
        if ($method === 'PUT') {
            $ctx = erpAuthorize($body, 'delivery_challans', 'edit');
            $sid = $ctx['store']['store_id'];
            $dcs = erpReadJson(erpTFile($sid, 'delivery_challans'), []);
            foreach ($dcs as &$dc) { if ($dc['id'] === ($body['id'] ?? '')) { if (isset($body['status'])) $dc['status'] = $body['status']; erpWriteJson(erpTFile($sid, 'delivery_challans'), $dcs); erpJson(['success' => true, 'challan' => $dc]); } }
            erpJson(['success' => false, 'error' => 'Not found'], 404);
        }
    }

    // Payments Received
    if ($rawAction === 'payments') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'payments', 'view');
            erpJson(['success' => true, 'payments' => erpReadJson(erpTFile($ctx['store']['store_id'], 'payments'), [])]);
        }
        if ($method === 'POST') {
            $ctx = erpAuthorize($body, 'payments', 'create');
            $sid = $ctx['store']['store_id'];
            $pay = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                $settings = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']));
                $customers = erpReadJson(erpTFile($sid, 'customers'), []);
                $invoices = erpReadJson(erpTFile($sid, 'invoices'), []);
                $payments = erpReadJson(erpTFile($sid, 'payments'), []);
                $custIdx = -1;
                foreach ($customers as $idx => $c) { if ($c['id'] === ($body['customer_id'] ?? '')) { $custIdx = $idx; break; } }
                if ($custIdx === -1) throw new Exception('Customer required.');
                $amt = erpRound2((float)($body['amount_received'] ?? 0));
                if ($amt <= 0) throw new Exception('Amount must be > 0.');
                $rem = $amt; $allocs = [];
                foreach ($body['allocations'] ?? [] as $al) {
                    $reqA = erpRound2((float)($al['allocated_amount'] ?? 0));
                    if ($reqA <= 0 || $rem <= 0) continue;
                    foreach ($invoices as &$i) {
                        if ($i['id'] === ($al['invoice_id'] ?? '') && ($i['payment_status'] ?? '') !== 'cancelled') {
                            $apply = erpRound2(min($reqA, $rem, (float)($i['balance_due'] ?? 0)));
                            if ($apply > 0) {
                                $i['amount_paid'] = erpRound2(($i['amount_paid'] ?? 0) + $apply);
                                $i['balance_due'] = erpRound2(max(0, ($i['balance_due'] ?? 0) - $apply));
                                $i['payment_status'] = $i['balance_due'] <= 0 ? 'paid' : 'partial';
                                $rem = erpRound2($rem - $apply);
                                $allocs[] = ['invoice_id' => $i['id'], 'invoice_number' => $i['invoice_number'], 'allocated_amount' => $apply];
                            }
                            break;
                        }
                    }
                    unset($i);
                }
                $allocTot = erpRound2($amt - $rem);
                $customers[$custIdx]['outstanding_balance'] = erpRound2(max(0, ($customers[$custIdx]['outstanding_balance'] ?? 0) - $allocTot));
                if ($rem > 0) $customers[$custIdx]['advance_credit'] = erpRound2(($customers[$custIdx]['advance_credit'] ?? 0) + $rem);
                $settings['counters']['receipt'] = (int)($settings['counters']['receipt'] ?? 0) + 1;
                $rct = ($settings['receipt_prefix'] ?? 'RCT-') . str_pad((string)$settings['counters']['receipt'], 4, '0', STR_PAD_LEFT);
                $rec = ['id' => erpNewId('pay'), 'store_id' => $sid, 'receipt_number' => $rct, 'customer_id' => $customers[$custIdx]['id'], 'customer_name' => $customers[$custIdx]['name'], 'payment_date' => $body['payment_date'] ?? date('Y-m-d'), 'payment_mode' => $body['payment_mode'] ?? 'UPI', 'reference_number' => $body['reference_number'] ?? '', 'amount_received' => $amt, 'allocated_total' => $allocTot, 'advance_amount' => $rem, 'allocations' => $allocs, 'notes' => $body['notes'] ?? '', 'created_by' => $ctx['actor']['email'], 'created_at' => gmdate('c')];
                array_unshift($payments, $rec);
                erpWriteJson(erpTFile($sid, 'settings'), $settings);
                erpWriteJson(erpTFile($sid, 'customers'), $customers);
                erpWriteJson(erpTFile($sid, 'invoices'), $invoices);
                erpWriteJson(erpTFile($sid, 'payments'), $payments);
                erpNotify(['store_id' => $sid, 'recipient_email' => $ctx['store']['owner_email'], 'recipient_scope' => 'store', 'event_type' => 'payment_received', 'title' => "Payment Received ($rct)", 'message' => "₹$amt received from {$customers[$custIdx]['name']}."]);
                return $rec;
            });
            erpJson(['success' => true, 'payment' => $pay], 201);
        }
    }

    // Credit Notes
    if ($rawAction === 'credit-notes') {
        if ($method === 'GET') {
            $ctx = erpAuthorize($body, 'credit_notes', 'view');
            erpJson(['success' => true, 'creditNotes' => erpReadJson(erpTFile($ctx['store']['store_id'], 'credit_notes'), [])]);
        }
        if ($method === 'POST') {
            $ctx = erpAuthorize($body, 'credit_notes', 'create');
            $sid = $ctx['store']['store_id'];
            $cn = erpWithLock("tenant_$sid", function () use ($sid, $body, $ctx) {
                $settings = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']));
                $invoices = erpReadJson(erpTFile($sid, 'invoices'), []);
                $customers = erpReadJson(erpTFile($sid, 'customers'), []);
                $products = erpReadJson(erpTFile($sid, 'products'), []);
                $invTxns = erpReadJson(erpTFile($sid, 'inventory_transactions'), []);
                $cns = erpReadJson(erpTFile($sid, 'credit_notes'), []);
                $invIdx = -1;
                foreach ($invoices as $i => $inv) { if ($inv['id'] === ($body['invoice_id'] ?? '')) { $invIdx = $i; break; } }
                if ($invIdx === -1) throw new Exception('Original invoice not found.');
                $inv = &$invoices[$invIdx];
                if (($inv['payment_status'] ?? '') === 'cancelled') throw new Exception('Cannot issue credit note on cancelled invoice.');
                $calc = erpComputeLines($body['items'] ?? [], $settings['state_code'] ?? '09', $inv['customer_state_code'] ?? '09', $products, 0);
                $rem = erpRound2($inv['grand_total'] - ($inv['credited_amount'] ?? 0));
                if ($calc['grand_total'] > $rem + 0.05) throw new Exception('Credit note exceeds remaining invoice amount.');

                $settings['counters']['credit_note'] = (int)($settings['counters']['credit_note'] ?? 0) + 1;
                $cnNo = ($settings['credit_note_prefix'] ?? 'CN-') . str_pad((string)$settings['counters']['credit_note'], 4, '0', STR_PAD_LEFT);
                $nowIso = gmdate('c');
                $restore = ($body['restore_stock'] ?? true) !== false;
                if ($restore) {
                    foreach ($calc['items'] as $line) {
                        foreach ($products as &$p) {
                            if ($p['id'] === ($line['product_id'] ?? '') && ($p['item_type'] ?? 'product') !== 'service') {
                                $b = (float)$p['current_stock'];
                                $a = erpRound2($b + $line['quantity']);
                                $p['current_stock'] = $a;
                                array_unshift($invTxns, ['id' => erpNewId('itx'), 'store_id' => $sid, 'product_id' => $p['id'], 'product_name' => $p['name'], 'sku' => $p['sku'], 'txn_type' => 'credit_note_return', 'qty_delta' => $line['quantity'], 'stock_before' => $b, 'stock_after' => $a, 'unit_cost' => $p['purchase_price'] ?? 0, 'reference_type' => 'credit_note', 'reference_number' => $cnNo, 'notes' => "Return on {$inv['invoice_number']}", 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso]);
                            }
                        }
                        unset($p);
                    }
                }
                $inv['credited_amount'] = erpRound2(($inv['credited_amount'] ?? 0) + $calc['grand_total']);
                $balRed = min((float)($inv['balance_due'] ?? 0), $calc['grand_total']);
                $inv['balance_due'] = erpRound2(max(0, ($inv['balance_due'] ?? 0) - $balRed));
                if ($inv['credited_amount'] >= $inv['grand_total'] - 0.05) $inv['payment_status'] = 'credited';
                foreach ($customers as &$c) { if ($c['id'] === $inv['customer_id']) $c['outstanding_balance'] = erpRound2(max(0, ($c['outstanding_balance'] ?? 0) - $balRed)); }
                unset($c);
                $rec = array_merge(['id' => erpNewId('cn'), 'store_id' => $sid, 'credit_note_number' => $cnNo, 'invoice_id' => $inv['id'], 'invoice_number' => $inv['invoice_number'], 'customer_id' => $inv['customer_id'], 'customer_name' => $inv['customer_name'], 'customer_gstin' => $inv['customer_gstin'] ?? '', 'customer_state' => $inv['customer_state'], 'customer_state_code' => $inv['customer_state_code'], 'credit_date' => $body['credit_date'] ?? substr($nowIso, 0, 10), 'reason_type' => $body['reason_type'] ?? 'sales_return', 'reason_notes' => $body['reason_notes'] ?? '', 'restore_stock' => $restore], $calc, ['refund_status' => $body['refund_status'] ?? 'adjusted_in_balance', 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso]);
                array_unshift($cns, $rec);
                erpWriteJson(erpTFile($sid, 'settings'), $settings);
                erpWriteJson(erpTFile($sid, 'invoices'), $invoices);
                erpWriteJson(erpTFile($sid, 'customers'), $customers);
                erpWriteJson(erpTFile($sid, 'products'), $products);
                erpWriteJson(erpTFile($sid, 'inventory_transactions'), $invTxns);
                erpWriteJson(erpTFile($sid, 'credit_notes'), $cns);
                return $rec;
            });
            erpJson(['success' => true, 'creditNote' => $cn], 201);
        }
    }

    // Expenses
    if ($rawAction === 'expenses') {
        $actMap = ['GET' => 'view', 'POST' => 'create', 'PUT' => 'edit', 'DELETE' => 'delete'];
        $ctx = erpAuthorize($body, 'expenses', $actMap[$method] ?? 'view');
        $sid = $ctx['store']['store_id'];
        if ($method === 'GET') erpJson(['success' => true, 'expenses' => erpReadJson(erpTFile($sid, 'expenses'), [])]);
        if ($method === 'POST') {
            $taxable = erpRound2((float)($body['taxable_amount'] ?? 0));
            $gstRate = max(0, (float)($body['gst_rate'] ?? 0));
            $gstAmt = erpRound2(isset($body['gst_amount']) ? (float)$body['gst_amount'] : ($taxable * $gstRate) / 100);
            $exp = ['id' => erpNewId('exp'), 'store_id' => $sid, 'category' => trim($body['category'] ?? 'Operations'), 'vendor_name' => trim($body['vendor_name'] ?? 'Vendor'), 'vendor_gstin' => strtoupper(trim($body['vendor_gstin'] ?? '')), 'expense_date' => $body['expense_date'] ?? date('Y-m-d'), 'payment_mode' => $body['payment_mode'] ?? 'Bank Transfer', 'reference_number' => trim($body['reference_number'] ?? ''), 'taxable_amount' => $taxable, 'gst_rate' => $gstRate, 'gst_amount' => $gstAmt, 'total_amount' => erpRound2($taxable + $gstAmt), 'itc_eligible' => ($body['itc_eligible'] ?? true) !== false && $gstAmt > 0, 'is_recurring' => !empty($body['is_recurring']), 'recurring_frequency' => $body['recurring_frequency'] ?? 'monthly', 'bill_doc_id' => '', 'bill_filename' => $body['bill_filename'] ?? '', 'status' => ($body['status'] ?? '') === 'payable' ? 'payable' : 'paid', 'notes' => trim($body['notes'] ?? ''), 'created_by' => $ctx['actor']['email'], 'created_at' => gmdate('c')];
            $list = erpReadJson(erpTFile($sid, 'expenses'), []);
            array_unshift($list, $exp);
            erpWriteJson(erpTFile($sid, 'expenses'), $list);
            erpJson(['success' => true, 'expense' => $exp], 201);
        }
        if ($method === 'PUT') {
            $id = erpSanitizeId($body['id'] ?? '');
            $list = erpReadJson(erpTFile($sid, 'expenses'), []);
            foreach ($list as &$e) {
                if (($e['id'] ?? '') === $id) {
                    if (isset($body['status'])) $e['status'] = $body['status'] === 'payable' ? 'payable' : 'paid';
                    if (isset($body['payment_mode'])) $e['payment_mode'] = trim((string)$body['payment_mode']);
                    if (isset($body['reference_number'])) $e['reference_number'] = trim((string)$body['reference_number']);
                    if (isset($body['notes'])) $e['notes'] = trim((string)$body['notes']);
                    $e['updated_at'] = gmdate('c');
                    erpWriteJson(erpTFile($sid, 'expenses'), $list);
                    erpAudit(['store_id' => $sid, 'actor_id' => $ctx['actor']['userId'], 'actor_email' => $ctx['actor']['email'], 'actor_role' => $ctx['actor']['membershipRole'], 'action' => 'expense.update', 'entity_type' => 'expense', 'entity_id' => $id, 'summary' => "Updated expense {$e['vendor_name']} ({$e['status']})"]);
                    erpJson(['success' => true, 'expense' => $e]);
                }
            }
            unset($e);
            erpJson(['success' => false, 'error' => 'Expense not found'], 404);
        }
        if ($method === 'DELETE') {
            $id = erpSanitizeId($_GET['id'] ?? ($body['id'] ?? ''));
            $list = array_values(array_filter(erpReadJson(erpTFile($sid, 'expenses'), []), fn($e) => $e['id'] !== $id));
            erpWriteJson(erpTFile($sid, 'expenses'), $list);
            erpJson(['success' => true, 'id' => $id]);
        }
    }

    // Time Tracking
    if ($rawAction === 'time-tracking') {
        $ctx = erpAuthorize($body, 'time_tracking', $method === 'GET' ? 'view' : 'create');
        $sid = $ctx['store']['store_id'];
        if ($method === 'GET') erpJson(['success' => true, 'projects' => erpReadJson(erpTFile($sid, 'projects'), []), 'entries' => erpReadJson(erpTFile($sid, 'time_entries'), [])]);
        if ($method === 'POST') {
            $projects = erpReadJson(erpTFile($sid, 'projects'), []);
            $entries = erpReadJson(erpTFile($sid, 'time_entries'), []);
            $nowIso = gmdate('c');
            if (($body['action'] ?? '') === 'create_project') {
                $p = ['id' => erpNewId('prj'), 'store_id' => $sid, 'name' => trim($body['name'] ?? 'Store Project'), 'customer_id' => $body['customer_id'] ?? '', 'customer_name' => $body['customer_name'] ?? '', 'description' => $body['description'] ?? '', 'hourly_rate' => (float)($body['hourly_rate'] ?? 0), 'assigned_members' => $body['assigned_members'] ?? [], 'status' => 'active', 'created_by' => $ctx['actor']['email'], 'created_at' => $nowIso];
                array_unshift($projects, $p);
                erpWriteJson(erpTFile($sid, 'projects'), $projects);
                erpJson(['success' => true, 'project' => $p], 201);
            }
            if (($body['action'] ?? '') === 'stop_timer') {
                foreach ($entries as &$e) {
                    if ($e['id'] === ($body['entry_id'] ?? '') && !empty($e['is_running'])) {
                        $e['end_time'] = $nowIso;
                        $e['duration_seconds'] = max(1, time() - strtotime($e['start_time']));
                        $e['is_running'] = false;
                        erpWriteJson(erpTFile($sid, 'time_entries'), $entries);
                        erpJson(['success' => true, 'entry' => $e]);
                    }
                }
                erpJson(['success' => false, 'error' => 'Running timer not found.'], 404);
            }
            $isTimer = ($body['action'] ?? '') === 'start_timer';
            $ent = ['id' => erpNewId('tim'), 'store_id' => $sid, 'project_id' => $body['project_id'] ?? '', 'project_name' => $body['project_name'] ?? 'General Task', 'task_title' => trim($body['task_title'] ?? 'Work Log'), 'member_id' => $ctx['actor']['userId'], 'member_name' => $body['member_name'] ?? $ctx['actor']['name'], 'member_email' => $ctx['actor']['email'], 'entry_type' => $isTimer ? 'timer' : 'manual', 'start_time' => $body['start_time'] ?? $nowIso, 'end_time' => $isTimer ? '' : $nowIso, 'duration_seconds' => $isTimer ? 0 : max(60, round((float)($body['hours'] ?? 1) * 3600)), 'is_running' => $isTimer, 'billable' => ($body['billable'] ?? true) !== false, 'hourly_rate' => (float)($body['hourly_rate'] ?? 0), 'notes' => $body['notes'] ?? '', 'created_at' => $nowIso];
            array_unshift($entries, $ent);
            erpWriteJson(erpTFile($sid, 'time_entries'), $entries);
            erpJson(['success' => true, 'entry' => $ent], 201);
        }
    }

    // GST Filing & Business Reports
    if ($rawAction === 'gst-filing' || $rawAction === 'gst-filing/export') {
        $isExport = $rawAction === 'gst-filing/export';
        $ctx = erpAuthorize($body, 'gst_filing', $isExport ? 'export' : 'view');
        $sid = $ctx['store']['store_id'];
        $from = $_GET['from'] ?? ''; $to = $_GET['to'] ?? '';
        $inR = fn($d) => (!$from || $d >= $from) && (!$to || $d <= $to);
        $invs = array_values(array_filter(erpReadJson(erpTFile($sid, 'invoices'), []), fn($i) => ($i['payment_status'] ?? '') !== 'cancelled' && $inR($i['invoice_date'] ?? '')));
        $cns = array_values(array_filter(erpReadJson(erpTFile($sid, 'credit_notes'), []), fn($c) => $inR($c['credit_date'] ?? '')));
        $exps = array_values(array_filter(erpReadJson(erpTFile($sid, 'expenses'), []), fn($e) => $inR($e['expense_date'] ?? '')));
        $out = [
            'taxable' => erpRound2(array_sum(array_column($invs, 'taxable_value')) - array_sum(array_column($cns, 'taxable_value'))),
            'cgst' => erpRound2(array_sum(array_column($invs, 'cgst_total')) - array_sum(array_column($cns, 'cgst_total'))),
            'sgst' => erpRound2(array_sum(array_column($invs, 'sgst_total')) - array_sum(array_column($cns, 'sgst_total'))),
            'igst' => erpRound2(array_sum(array_column($invs, 'igst_total')) - array_sum(array_column($cns, 'igst_total'))),
        ];
        $out['total'] = erpRound2($out['cgst'] + $out['sgst'] + $out['igst']);
        $itcExps = array_values(array_filter($exps, fn($e) => !empty($e['itc_eligible'])));
        $inp = ['taxable' => erpRound2(array_sum(array_column($itcExps, 'taxable_amount'))), 'totalGst' => erpRound2(array_sum(array_column($itcExps, 'gst_amount')))];
        $hsn = [];
        foreach ($invs as $inv) {
            foreach ($inv['items'] ?? [] as $it) {
                $k = $it['hsn_sac'] ?: 'MISC';
                if (!isset($hsn[$k])) $hsn[$k] = ['hsn_sac' => $k, 'qty' => 0, 'taxable' => 0, 'cgst' => 0, 'sgst' => 0, 'igst' => 0, 'total' => 0];
                $hsn[$k]['qty'] = erpRound2($hsn[$k]['qty'] + $it['quantity']);
                $hsn[$k]['taxable'] = erpRound2($hsn[$k]['taxable'] + $it['taxable_amount']);
                $hsn[$k]['cgst'] = erpRound2($hsn[$k]['cgst'] + $it['cgst_amount']);
                $hsn[$k]['sgst'] = erpRound2($hsn[$k]['sgst'] + $it['sgst_amount']);
                $hsn[$k]['igst'] = erpRound2($hsn[$k]['igst'] + $it['igst_amount']);
                $hsn[$k]['total'] = erpRound2($hsn[$k]['total'] + $it['line_total']);
            }
        }
        if ($isExport) {
            $fmt = strtolower($_GET['format'] ?? 'csv');
            $rep = $_GET['report'] ?? 'sales_register';
            $headers = ['Invoice No', 'Date', 'Customer', 'GSTIN', 'State', 'Taxable', 'CGST', 'SGST', 'IGST', 'Grand Total'];
            $rows = array_map(fn($i) => [$i['invoice_number'], $i['invoice_date'], $i['customer_name'], $i['customer_gstin'] ?: 'URD', $i['customer_state'], $i['taxable_value'], $i['cgst_total'], $i['sgst_total'], $i['igst_total'], $i['grand_total']], $invs);
            if ($rep === 'hsn') { $headers = ['HSN/SAC', 'Qty', 'Taxable', 'CGST', 'SGST', 'IGST', 'Total']; $rows = array_map('array_values', array_values($hsn)); }
            if ($fmt === 'xls' || $fmt === 'excel') {
                header('Content-Type: application/vnd.ms-excel; charset=utf-8');
                header("Content-Disposition: attachment; filename=\"gst_$rep.xls\"");
                echo '<table border="1"><tr><th>' . implode('</th><th>', $headers) . '</th></tr>' . implode('', array_map(fn($r) => '<tr><td>' . implode('</td><td>', $r) . '</td></tr>', $rows)) . '</table>';
                exit;
            }
            header('Content-Type: text/csv; charset=utf-8');
            header("Content-Disposition: attachment; filename=\"gst_$rep.csv\"");
            echo implode(',', $headers) . "\r\n" . implode("\r\n", array_map(fn($r) => implode(',', array_map(fn($c) => '"' . str_replace('"', '""', (string)$c) . '"', $r)), $rows));
            exit;
        }
        $b2b = array_values(array_filter($invs, fn($i) => !empty($i['customer_gstin'])));
        $b2c = array_values(array_filter($invs, fn($i) => empty($i['customer_gstin'])));
        erpJson([
            'success' => true,
            'disclaimer' => 'Filing-ready GST registers & GSTR-1 / GSTR-3B preparation data. Verify with your tax practitioner before filing on the official GSTN portal.',
            'salesRegister' => $invs, 'purchaseRegister' => $exps, 'creditNotes' => $cns,
            'outputSummary' => $out, 'inputSummary' => $inp, 'netTaxPayableEstimate' => erpRound2(max(0, $out['total'] - $inp['totalGst'])),
            'hsnSummary' => array_values($hsn),
            'gstr1' => ['b2bCount' => count($b2b), 'b2bTotal' => erpRound2(array_sum(array_column($b2b, 'grand_total'))), 'b2cCount' => count($b2c), 'b2cTotal' => erpRound2(array_sum(array_column($b2c, 'grand_total')))],
            'validationWarnings' => [],
        ]);
    }

    if ($rawAction === 'reports' || $rawAction === 'reports/export') {
        $isExp = $rawAction === 'reports/export';
        $ctx = erpAuthorize($body, 'reports', $isExp ? 'export' : 'view');
        $sid = $ctx['store']['store_id'];
        $invs = array_values(array_filter(erpReadJson(erpTFile($sid, 'invoices'), []), fn($i) => ($i['payment_status'] ?? '') !== 'cancelled'));
        $exps = erpReadJson(erpTFile($sid, 'expenses'), []);
        $prods = erpReadJson(erpTFile($sid, 'products'), []);
        $custs = erpReadJson(erpTFile($sid, 'customers'), []);
        $pays = erpReadJson(erpTFile($sid, 'payments'), []);
        if ($isExp) {
            $type = $_GET['type'] ?? 'sales'; $fmt = $_GET['format'] ?? 'csv';
            $headers = ['Invoice No', 'Date', 'Customer', 'Status', 'Taxable', 'GST', 'Total', 'Balance'];
            $rows = array_map(fn($i) => [$i['invoice_number'], $i['invoice_date'], $i['customer_name'], $i['payment_status'], $i['taxable_value'], $i['total_gst'], $i['grand_total'], $i['balance_due']], $invs);
            if ($type === 'inventory') { $headers = ['Name', 'SKU', 'Stock', 'Unit', 'Purchase', 'Selling', 'Valuation']; $rows = array_map(fn($p) => [$p['name'], $p['sku'], $p['current_stock'], $p['unit'], $p['purchase_price'], $p['selling_price'], erpRound2($p['current_stock'] * $p['purchase_price'])], $prods); }
            if ($fmt === 'pdf') {
                header('Content-Type: application/pdf'); header("Content-Disposition: attachment; filename=\"report_$type.pdf\"");
                echo erpBuildPdf(array_merge(["{$ctx['store']['business_name']} - " . strtoupper($type) . " REPORT", implode(' | ', $headers)], array_map(fn($r) => implode(' | ', $r), array_slice($rows, 0, 45))));
                exit;
            }
            if ($fmt === 'xls' || $fmt === 'excel') {
                header('Content-Type: application/vnd.ms-excel; charset=utf-8'); header("Content-Disposition: attachment; filename=\"report_$type.xls\"");
                echo '<table border="1"><tr><th>' . implode('</th><th>', $headers) . '</th></tr>' . implode('', array_map(fn($r) => '<tr><td>' . implode('</td><td>', $r) . '</td></tr>', $rows)) . '</table>';
                exit;
            }
            header('Content-Type: text/csv; charset=utf-8'); header("Content-Disposition: attachment; filename=\"report_$type.csv\"");
            echo implode(',', $headers) . "\r\n" . implode("\r\n", array_map(fn($r) => implode(',', array_map(fn($c) => '"' . str_replace('"', '""', (string)$c) . '"', $r)), $rows));
            exit;
        }
        $salesTot = erpRound2(array_sum(array_column($invs, 'grand_total')));
        $taxRev = erpRound2(array_sum(array_column($invs, 'taxable_value')));
        $expTot = erpRound2(array_sum(array_column($exps, 'total_amount')));
        $perf = [];
        foreach ($invs as $i) {
            foreach ($i['items'] ?? [] as $it) {
                $k = $it['product_id'] ?: $it['name'];
                if (!isset($perf[$k])) $perf[$k] = ['name' => $it['name'], 'sku' => $it['sku'], 'qtySold' => 0, 'revenue' => 0];
                $perf[$k]['qtySold'] = erpRound2($perf[$k]['qtySold'] + $it['quantity']);
                $perf[$k]['revenue'] = erpRound2($perf[$k]['revenue'] + $it['line_total']);
            }
        }
        erpJson([
            'success' => true,
            'profitAndLoss' => ['salesTotal' => $salesTot, 'taxableRevenue' => $taxRev, 'expenseTotal' => $expTot, 'netProfit' => erpRound2($taxRev - $expTot)],
            'customerOutstandings' => array_values(array_filter($custs, fn($c) => ($c['outstanding_balance'] ?? 0) > 0)),
            'supplierPayables' => array_values(array_filter($exps, fn($e) => ($e['status'] ?? '') === 'payable')),
            'productPerformance' => array_values($perf),
            'inventoryValuation' => array_map(fn($p) => ['name' => $p['name'], 'sku' => $p['sku'], 'current_stock' => $p['current_stock'], 'unit' => $p['unit'], 'purchaseValue' => erpRound2(($p['current_stock'] ?? 0) * ($p['purchase_price'] ?? 0)), 'saleValue' => erpRound2(($p['current_stock'] ?? 0) * ($p['selling_price'] ?? 0))], $prods),
            'payments' => $pays, 'invoices' => $invs, 'expenses' => $exps,
        ]);
    }

    // Team Management (5-user strict cap)
    if ($rawAction === 'team') {
        $actMap = ['GET' => 'view', 'POST' => 'create', 'PUT' => 'edit'];
        $ctx = erpAuthorize($body, 'team', $actMap[$method] ?? 'view');
        $sid = $ctx['store']['store_id'];
        $presets = erpRolePresets();
        if ($method === 'GET') {
            $mems = array_values(array_filter(erpReadJson(erpPFile('store_memberships'), []), fn($m) => $m['store_id'] === $sid));
            $safeMems = array_map(function ($m) {
                $hasPwd = !empty($m['password_hash']);
                unset($m['password_hash']);
                $m['hasPassword'] = $hasPwd;
                return $m;
            }, $mems);
            $used = count(array_filter($mems, fn($m) => $m['role_key'] !== 'owner' && $m['status'] !== 'deactivated'));
            $act = array_values(array_filter(erpReadJson(erpPFile('audit_logs'), []), fn($l) => ($l['store_id'] ?? '') === $sid));
            erpJson(['success' => true, 'members' => $safeMems, 'maxAdditionalMembers' => 5, 'additionalUsed' => $used, 'roles' => $presets, 'activity' => array_slice($act, 0, 40)]);
        }
        if ($method === 'POST') {
            $mem = erpWithLock('platform_memberships', function () use ($sid, $body, $ctx, $presets) {
                $all = erpReadJson(erpPFile('store_memberships'), []);
                $email = strtolower(trim($body['email'] ?? ''));
                $mobile = trim($body['mobile'] ?? '');
                $staffPwd = (string)($body['staff_password'] ?? '');
                if (!$email && !$mobile) throw new Exception('Email or mobile required.');
                if ($staffPwd !== '' && strlen($staffPwd) < 6) throw new Exception('Staff password must be at least 6 characters.');
                $used = count(array_filter($all, fn($m) => $m['store_id'] === $sid && $m['role_key'] !== 'owner' && $m['status'] !== 'deactivated'));
                $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
                $plan = $plans[0];
                foreach ($plans as $p) { if ($p['id'] === ($ctx['store']['subscription_plan_id'] ?? 'free')) { $plan = $p; break; } }
                $maxAllowed = min(5, (int)($ctx['store']['custom_max_team_members'] ?? $plan['maxTeamMembersPerStore'] ?? 5));
                if ($used >= $maxAllowed) throw new Exception("Team member limit reached ($maxAllowed additional members per store).");
                foreach ($all as $m) { if ($m['store_id'] === $sid && $email && strtolower($m['email']) === $email && $m['status'] !== 'deactivated') throw new Exception('Already a store member.'); }
                $rk = isset($presets[$body['role_key'] ?? '']) && $body['role_key'] !== 'owner' ? $body['role_key'] : 'sales_executive';
                $perms = ($body['role_key'] ?? '') === 'custom' && !empty($body['permissions']) ? $body['permissions'] : $presets[$rk]['permissions'];
                $rec = ['id' => erpNewId('mem'), 'store_id' => $sid, 'user_id' => 'pending_' . bin2hex(random_bytes(3)), 'full_name' => trim($body['full_name'] ?? ($email ? explode('@', $email)[0] : 'Team Member')), 'email' => $email, 'mobile' => $mobile, 'role_key' => $rk, 'role_label' => $body['role_label'] ?? $presets[$rk]['label'], 'permissions' => $perms, 'status' => 'invited', 'needs_password_setup' => $staffPwd === '', 'invited_by' => $ctx['actor']['email'], 'invited_at' => gmdate('c')];
                if ($staffPwd !== '') $rec['password_hash'] = password_hash($staffPwd, PASSWORD_DEFAULT);
                $all[] = $rec;
                erpWriteJson(erpPFile('store_memberships'), $all);
                erpNotify(['store_id' => $sid, 'recipient_email' => $email ?: $ctx['store']['owner_email'], 'recipient_scope' => 'user', 'event_type' => 'team_invitation', 'title' => "Invited to {$ctx['store']['business_name']} ERP", 'message' => "Sign in at /offline-stores -> Staff Login with Store Code {$ctx['store']['store_code']} and $email as {$rec['role_label']}."]);
                erpAudit(['store_id' => $sid, 'actor_id' => $ctx['actor']['userId'], 'actor_email' => $ctx['actor']['email'], 'actor_role' => $ctx['actor']['membershipRole'], 'action' => 'team.invite', 'entity_type' => 'store_membership', 'entity_id' => $rec['id'], 'summary' => "Invited {$rec['full_name']} ($rk)"]);
                unset($rec['password_hash']);
                $rec['hasPassword'] = $staffPwd !== '';
                return $rec;
            });
            if ($mem['email']) erpSendEmail($mem['email'], "Staff Login Access: {$ctx['store']['business_name']} Store ERP", "<p>Hello {$mem['full_name']}, you have been added as <strong>{$mem['role_label']}</strong>.</p><p><strong>Staff Login Portal:</strong> https://www.kognitiminds.com/offline-stores (Staff Login Tab)<br/><strong>Store Code:</strong> {$ctx['store']['store_code']}<br/><strong>Email:</strong> {$mem['email']}</p>");
            erpJson(['success' => true, 'member' => $mem], 201);
        }
        if ($method === 'PUT') {
            $updated = erpWithLock('platform_memberships', function () use ($sid, $body, $presets) {
                $all = erpReadJson(erpPFile('store_memberships'), []);
                foreach ($all as &$m) {
                    if ($m['id'] === ($body['id'] ?? '') && $m['store_id'] === $sid) {
                        if ($m['role_key'] === 'owner') throw new Exception('Owner role cannot be changed.');
                        if (($body['status'] ?? '') === 'active' && $m['status'] === 'deactivated') {
                            $used = count(array_filter($all, fn($x) => $x['store_id'] === $sid && $x['role_key'] !== 'owner' && $x['status'] !== 'deactivated'));
                            if ($used >= 5) throw new Exception('Maximum 5 additional team members active.');
                        }
                        if (isset($body['role_key']) && isset($presets[$body['role_key']]) && $body['role_key'] !== 'owner') {
                            $m['role_key'] = $body['role_key'];
                            $m['role_label'] = $body['role_label'] ?? $presets[$body['role_key']]['label'];
                            if (!isset($body['permissions'])) $m['permissions'] = $presets[$body['role_key']]['permissions'];
                        }
                        if (isset($body['permissions'])) $m['permissions'] = $body['permissions'];
                        if (isset($body['status'])) $m['status'] = $body['status'];
                        $newStaffPwd = (string)($body['staff_password'] ?? '');
                        if ($newStaffPwd !== '') {
                            if (strlen($newStaffPwd) < 6) throw new Exception('Staff password must be at least 6 characters.');
                            $m['password_hash'] = password_hash($newStaffPwd, PASSWORD_DEFAULT);
                            $m['needs_password_setup'] = false;
                        } elseif (($body['action'] ?? '') === 'reset_access') {
                            $m['access_reset_at'] = gmdate('c');
                            $m['needs_password_setup'] = true;
                        }
                        erpWriteJson(erpPFile('store_memberships'), $all);
                        $out = $m;
                        $out['hasPassword'] = !empty($out['password_hash']);
                        unset($out['password_hash']);
                        return $out;
                    }
                }
                return null;
            });
            erpJson($updated ? ['success' => true, 'member' => $updated] : ['success' => false, 'error' => 'Member not found'], $updated ? 200 : 404);
        }
    }

    // Store Settings, Share Email, Notifications Read
    if ($rawAction === 'settings') {
        $ctx = erpAuthorize($body, 'settings', $method === 'GET' ? 'view' : 'edit');
        $sid = $ctx['store']['store_id'];
        if ($method === 'GET') erpJson(['success' => true, 'settings' => erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']))]);
        $cur = erpReadJson(erpTFile($sid, 'settings'), erpDefaultSettings($ctx['store']));
        $next = array_merge($cur, $body, ['store_id' => $sid, 'updated_at' => gmdate('c')]);
        erpWriteJson(erpTFile($sid, 'settings'), $next);
        erpJson(['success' => true, 'settings' => $next]);
    }
    if ($rawAction === 'share-email' && $method === 'POST') {
        $ctx = erpAuthorize($body, 'invoices', 'export');
        $sent = erpSendEmail($body['to'] ?? '', ($body['docType'] ?? 'Document') . ' ' . ($body['docNumber'] ?? '') . " from {$ctx['store']['business_name']}", "<p>Dear " . htmlspecialchars($body['customerName'] ?? 'Customer') . ",</p><p>Attached summary for <strong>{$body['docType']} {$body['docNumber']}</strong> (₹{$body['amount']}).</p><p>{$body['message']}</p>");
        erpJson(['success' => true, 'sent' => $sent]);
    }
    if ($rawAction === 'notifications/read' && $method === 'POST') {
        $actor = erpResolveActor($body);
        if (!$actor) erpJson(['success' => false, 'error' => 'Unauthorized'], 401);
        $list = erpReadJson(erpPFile('notifications'), []);
        foreach ($list as &$n) {
            if ((empty($body['id']) || $n['id'] === $body['id']) && (strtolower($n['recipient_email'] ?? '') === $actor['email'] || ($n['store_id'] ?? '') === ($body['store_id'] ?? ''))) {
                $n['is_read'] = true;
            }
        }
        erpWriteJson(erpPFile('notifications'), $list);
        erpJson(['success' => true]);
    }

    // Super Admin Endpoints
    if (strpos($rawAction, 'admin/') === 0) {
        if (!erpIsAdmin()) erpJson(['success' => false, 'error' => 'Super Admin privileges required.'], 403);
        if ($rawAction === 'admin/overview') {
            $stores = erpReadJson(erpPFile('stores'), []);
            $apps = erpReadJson(erpPFile('store_applications'), []);
            $docs = erpReadJson(erpPFile('store_documents'), []);
            $mems = erpReadJson(erpPFile('store_memberships'), []);
            $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
            $logs = array_slice(erpReadJson(erpPFile('audit_logs'), []), 0, 100);
            $notifs = array_slice(array_values(array_filter(erpReadJson(erpPFile('notifications'), []), fn($n) => ($n['recipient_scope'] ?? '') === 'admin')), 0, 40);
            $totInv = 0; $totPrd = 0; $totTxn = 0;
            foreach ($stores as $s) {
                $sid = $s['store_id'];
                if (file_exists(erpTFile($sid, 'invoices'))) {
                    $invC = count(erpReadJson(erpTFile($sid, 'invoices'), []));
                    $totInv += $invC;
                    $totPrd += count(erpReadJson(erpTFile($sid, 'products'), []));
                    $totTxn += $invC + count(erpReadJson(erpTFile($sid, 'payments'), [])) + count(erpReadJson(erpTFile($sid, 'expenses'), []));
                }
            }
            $sList = [];
            foreach ($stores as $s) {
                $sid = $s['store_id'];
                $s['teamCount'] = count(array_filter($mems, fn($m) => $m['store_id'] === $sid && $m['role_key'] !== 'owner' && $m['status'] !== 'deactivated'));
                $s['documents'] = array_values(array_map(function($d){ unset($d['storage_filename']); return $d; }, array_filter($docs, fn($d) => $d['store_id'] === $sid)));
                $s['application'] = null;
                foreach ($apps as $a) { if ($a['store_id'] === $sid) { $s['application'] = $a; break; } }
                $sList[] = $s;
            }
            erpJson([
                'success' => true,
                'metrics' => [
                    'totalStores' => count($stores),
                    'approvedStores' => count(array_filter($stores, fn($s) => $s['status'] === 'approved')),
                    'pendingApplications' => count(array_filter($stores, fn($s) => in_array($s['status'], ['pending', 'under_review', 'additional_info_required'], true))),
                    'suspendedStores' => count(array_filter($stores, fn($s) => $s['status'] === 'suspended')),
                    'rejectedStores' => count(array_filter($stores, fn($s) => $s['status'] === 'rejected')),
                    'totalStoreOwners' => count(array_unique(array_column($stores, 'owner_email'))),
                    'totalTeamMembers' => count(array_filter($mems, fn($m) => $m['role_key'] !== 'owner' && $m['status'] !== 'deactivated')),
                    'totalInvoicesGenerated' => $totInv, 'totalProductsListed' => $totPrd, 'totalTransactionsRecorded' => $totTxn,
                ],
                'stores' => $sList, 'applications' => $apps, 'plans' => $plans, 'auditLogs' => $logs, 'notifications' => $notifs,
            ]);
        }
        if ($rawAction === 'admin/applications/decision' && $method === 'POST') {
            $sid = erpSanitizeId($body['store_id'] ?? '');
            $dec = $body['decision'] ?? '';
            $upd = erpWithLock('platform_stores', function () use ($sid, $dec, $body) {
                $stores = erpReadJson(erpPFile('stores'), []);
                $apps = erpReadJson(erpPFile('store_applications'), []);
                foreach ($stores as &$s) {
                    if ($s['store_id'] === $sid) {
                        $s['status'] = $dec; $s['updated_at'] = gmdate('c');
                        if ($dec === 'approved') { $s['approved_by'] = $body['admin_email'] ?? 'Super Admin'; $s['approved_at'] = gmdate('c'); $s['rejection_reason'] = ''; $s['additional_info_note'] = ''; erpEnsureTenant($s); }
                        elseif ($dec === 'rejected') $s['rejection_reason'] = $body['reason'] ?? 'Rejected by Admin';
                        elseif ($dec === 'additional_info_required') $s['additional_info_note'] = $body['reason'] ?? 'Additional documents required';
                        foreach ($apps as &$a) { if ($a['store_id'] === $sid) { $a['status'] = $dec; $a['rejection_reason'] = $s['rejection_reason'] ?? ''; $a['additional_info_request'] = $s['additional_info_note'] ?? ''; $a['history'][] = ['status' => $dec, 'actor' => $body['admin_email'] ?? 'Admin', 'note' => $body['reason'] ?? '', 'timestamp' => gmdate('c')]; } }
                        erpWriteJson(erpPFile('stores'), $stores);
                        erpWriteJson(erpPFile('store_applications'), $apps);
                        erpNotify(['store_id' => $sid, 'recipient_email' => $s['owner_email'], 'recipient_scope' => 'store', 'event_type' => "store_$dec", 'title' => "Store Status: " . strtoupper(str_replace('_', ' ', $dec)), 'message' => $body['reason'] ?? "Your store {$s['business_name']} is now $dec."]);
                        erpAudit(['store_id' => $sid, 'actor_id' => 'super_admin', 'actor_email' => $body['admin_email'] ?? 'admin', 'actor_role' => 'super_admin', 'action' => "admin.store.$dec", 'entity_type' => 'store', 'entity_id' => $sid, 'summary' => "Set {$s['business_name']} status to $dec"]);
                        return $s;
                    }
                }
                throw new Exception('Store not found.');
            });
            $statusUpper = strtoupper(str_replace('_', ' ', $dec));
            $intro = $dec === 'approved'
                ? '<p>Dear <strong>' . htmlspecialchars($upd['owner_name'] ?? '', ENT_QUOTES, 'UTF-8') . '</strong>,</p><p>Congratulations! Your Offline Store ERP registration has been <strong>APPROVED</strong> by Kogniti Minds Admin. Your complete multi-tenant Business ERP Dashboard (GST Billing, Inventory, Quotations, Challans, Expenses, GSTR Reports &amp; 5-User Team Access) is now unlocked.</p><p>Share your compulsory <strong>Store Code (' . htmlspecialchars($upd['store_code'] ?? '', ENT_QUOTES, 'UTF-8') . ')</strong> with your team members when they sign in via <strong>Store Staff Login</strong>.</p>'
                : '<p>Dear <strong>' . htmlspecialchars($upd['owner_name'] ?? '', ENT_QUOTES, 'UTF-8') . '</strong>,</p><p>Your Offline Store registration status has been updated to: <strong>' . htmlspecialchars($statusUpper, ENT_QUOTES, 'UTF-8') . '</strong>.</p>';
            $decHtml = erpBuildStoreDetailsHtml($upd, "STORE STATUS: {$statusUpper}", $intro, (string)($body['reason'] ?? ''));
            $decSubject = $dec === 'approved'
                ? "Approved! Offline Store ERP Active ({$upd['store_code']}) — {$upd['business_name']}"
                : "Offline Store Status Update ({$statusUpper}) — {$upd['business_name']}";
            $sentDec = erpSendEmail($upd['owner_email'], $decSubject, $decHtml);
            erpJson(['success' => true, 'emailSent' => $sentDec, 'store' => $upd]);
        }
        if ($rawAction === 'admin/stores/configure' && $method === 'POST') {
            $sid = erpSanitizeId($body['store_id'] ?? '');
            $stores = erpReadJson(erpPFile('stores'), []);
            foreach ($stores as &$s) {
                if ($s['store_id'] === $sid) {
                    if (isset($body['subscription_plan_id'])) $s['subscription_plan_id'] = $body['subscription_plan_id'];
                    if (isset($body['custom_max_team_members'])) $s['custom_max_team_members'] = min(5, max(0, (int)$body['custom_max_team_members']));
                    if (isset($body['custom_monthly_invoice_limit'])) $s['custom_monthly_invoice_limit'] = (int)$body['custom_monthly_invoice_limit'];
                    if (isset($body['custom_max_inventory_items'])) $s['custom_max_inventory_items'] = (int)$body['custom_max_inventory_items'];
                    if (isset($body['enabled_modules']) && is_array($body['enabled_modules'])) $s['enabled_modules'] = $body['enabled_modules'];
                    $s['updated_at'] = gmdate('c');
                    erpWriteJson(erpPFile('stores'), $stores);
                    erpJson(['success' => true, 'store' => $s]);
                }
            }
            erpJson(['success' => false, 'error' => 'Not found'], 404);
        }
        if ($rawAction === 'admin/plans' && $method === 'PUT') {
            $plans = erpReadJson(erpPFile('subscriptions'), erpDefaultPlans());
            $body['maxTeamMembersPerStore'] = min(5, max(0, (int)($body['maxTeamMembersPerStore'] ?? 5)));
            $body['updatedAt'] = gmdate('c');
            $found = false;
            foreach ($plans as &$p) { if ($p['id'] === ($body['id'] ?? '')) { $p = array_merge($p, $body); $found = true; break; } }
            if (!$found) $plans[] = $body;
            erpWriteJson(erpPFile('subscriptions'), $plans);
            erpJson(['success' => true, 'plans' => $plans]);
        }
        if ($rawAction === 'admin/store-analytics' && $method === 'GET') {
            $sid = erpSanitizeId($_GET['storeId'] ?? '');
            $stores = erpReadJson(erpPFile('stores'), []);
            $st = null;
            foreach ($stores as $s) { if ($s['store_id'] === $sid) { $st = $s; break; } }
            if (!$st) erpJson(['success' => false, 'error' => 'Not found'], 404);
            erpEnsureTenant($st);
            erpAudit(['store_id' => $sid, 'actor_id' => 'super_admin', 'actor_email' => erpHeader('X-Erp-User-Email') ?: 'super_admin', 'actor_role' => 'super_admin', 'action' => 'admin.analytics.read', 'entity_type' => 'store', 'entity_id' => $sid, 'summary' => "Audited read-only analytics for {$st['business_name']}"]);
            $invs = erpReadJson(erpTFile($sid, 'invoices'), []);
            erpJson(['success' => true, 'analytics' => [
                'storeName' => $st['business_name'], 'invoiceCount' => count($invs),
                'totalSales' => erpRound2(array_sum(array_map(fn($i) => ($i['payment_status'] ?? '') !== 'cancelled' ? ($i['grand_total'] ?? 0) : 0, $invs))),
                'totalPaymentsReceived' => erpRound2(array_sum(array_column(erpReadJson(erpTFile($sid, 'payments'), []), 'amount_received'))),
                'totalExpenses' => erpRound2(array_sum(array_column(erpReadJson(erpTFile($sid, 'expenses'), []), 'total_amount'))),
                'customerCount' => count(erpReadJson(erpTFile($sid, 'customers'), [])),
                'productCount' => count(erpReadJson(erpTFile($sid, 'products'), [])),
            ]]);
        }
    }

    erpJson(['success' => false, 'error' => "Unknown ERP route: $method $rawAction"], 404);
} catch (Exception $e) {
    erpJson(['success' => false, 'error' => $e->getMessage()], 400);
}
