<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Seller & Business GSTIN Verification Endpoint
 * Supports:
 *   - GET/POST ?action=verify&gstin=...  -> Validates Mod-36 GSTN checksum, decodes State/PAN/Constitution,
 *     checks Kogniti verified corporate & B2B registry, and queries optional GSP live API if configured.
 *   - POST ?action=save_settings         -> Admin-only configuration for optional external GSP API key.
 */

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

function gstStorageDir() {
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

function gstResolveVault() {
    $vaultFile = gstStorageDir() . '/.gstin_secrets.json';
    if (file_exists($vaultFile) && is_readable($vaultFile)) {
        $vault = json_decode((string)@file_get_contents($vaultFile), true);
        if (is_array($vault)) return $vault;
    }
    return [];
}

function gstResolveKey($key) {
    foreach ([$key, 'REDIRECT_' . $key, 'VITE_' . $key] as $k) {
        $v = getenv($k);
        if ($v !== false && trim($v) !== '') return trim($v);
        if (!empty($_ENV[$k])) return trim((string)$_ENV[$k]);
        if (!empty($_SERVER[$k])) return trim((string)$_SERVER[$k]);
    }
    $vault = gstResolveVault();
    if (!empty($vault[$key])) {
        return trim((string)$vault[$key]);
    }
    return '';
}

function gstAnyGspConfigured() {
    $hasApiSetu = gstResolveKey('APISETU_API_KEY') !== '' && gstResolveKey('APISETU_CLIENT_ID') !== '';
    $hasGstinCheck = gstResolveKey('GSTIN_CHECK_API_KEY') !== '';
    $hasAppyflow = gstResolveKey('APPYFLOW_GST_KEY') !== '';
    return $hasApiSetu || $hasGstinCheck || $hasAppyflow;
}

function gstMaskKey($k) {
    $k = trim((string)$k);
    if ($k === '') return '';
    if (strlen($k) <= 8) return str_repeat('•', strlen($k));
    return substr($k, 0, 4) . str_repeat('•', max(4, strlen($k) - 8)) . substr($k, -4);
}

function gstStateMap() {
    return [
        '01' => 'Jammu & Kashmir', '02' => 'Himachal Pradesh', '03' => 'Punjab',
        '04' => 'Chandigarh', '05' => 'Uttarakhand', '06' => 'Haryana',
        '07' => 'Delhi', '08' => 'Rajasthan', '09' => 'Uttar Pradesh',
        '10' => 'Bihar', '11' => 'Sikkim', '12' => 'Arunachal Pradesh',
        '13' => 'Nagaland', '14' => 'Manipur', '15' => 'Mizoram',
        '16' => 'Tripura', '17' => 'Meghalaya', '18' => 'Assam',
        '19' => 'West Bengal', '20' => 'Jharkhand', '21' => 'Odisha',
        '22' => 'Chhattisgarh', '23' => 'Madhya Pradesh', '24' => 'Gujarat',
        '25' => 'Daman & Diu', '26' => 'Dadra & Nagar Haveli and Daman & Diu', '27' => 'Maharashtra',
        '28' => 'Andhra Pradesh (Pre-division)', '29' => 'Karnataka', '30' => 'Goa',
        '31' => 'Lakshadweep', '32' => 'Kerala', '33' => 'Tamil Nadu',
        '34' => 'Puducherry', '35' => 'Andaman & Nicobar Islands', '36' => 'Telangana',
        '37' => 'Andhra Pradesh', '38' => 'Ladakh', '97' => 'Other Territory',
    ];
}

function gstEntityMap() {
    return [
        'P' => 'Sole Proprietorship / Individual',
        'C' => 'Private / Public Limited Company',
        'F' => 'Partnership Firm / LLP',
        'H' => 'Hindu Undivided Family (HUF)',
        'T' => 'Trust',
        'A' => 'Association of Persons (AOP)',
        'B' => 'Body of Individuals (BOI)',
        'L' => 'Local Authority',
        'G' => 'Government Department / PSU',
        'J' => 'Artificial Juridical Person',
    ];
}

function gstVerifyChecksum($gstin) {
    $charset = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    $sum = 0;
    for ($i = 0; $i < 14; $i++) {
        $cp = strpos($charset, $gstin[$i]);
        if ($cp === false) return false;
        $factor = ($i % 2 === 0) ? 1 : 2;
        $prod = $cp * $factor;
        $sum += intdiv($prod, 36) + ($prod % 36);
    }
    $checkIdx = (36 - ($sum % 36)) % 36;
    $expectedChar = $charset[$checkIdx];
    return $gstin[14] === $expectedChar;
}

function gstVerifyDetailed($rawGstin) {
    $gstin = strtoupper(preg_replace('/\s+/', '', (string)$rawGstin));
    if ($gstin === '') {
        return ['success' => false, 'valid' => false, 'error' => 'Please enter a 15-character GSTIN number.'];
    }
    if (!preg_match('/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/', $gstin)) {
        return [
            'success' => true,
            'valid' => false,
            'gstin' => $gstin,
            'error' => 'Invalid GSTIN format. Must be 15 characters (e.g. 09AALCK4750F1ZC).',
        ];
    }

    $states = gstStateMap();
    $stateCode = substr($gstin, 0, 2);
    if (!isset($states[$stateCode])) {
        return [
            'success' => true,
            'valid' => false,
            'gstin' => $gstin,
            'error' => "Invalid GST State Code ($stateCode).",
        ];
    }

    $checksumValid = gstVerifyChecksum($gstin);
    $pan = substr($gstin, 2, 10);
    $entityCode = $pan[3] ?? '';
    $entities = gstEntityMap();
    $constitution = $entities[$entityCode] ?? 'Registered Business Entity';
    $entitySerial = $gstin[12];
    $taxTreatment = ($stateCode === '09')
        ? 'Intra-State Supply (CGST 9% + SGST 9%)'
        : 'Inter-State Supply (IGST 18%)';

    if (!$checksumValid) {
        return [
            'success' => true,
            'valid' => false,
            'gstin' => $gstin,
            'stateCode' => $stateCode,
            'stateName' => $states[$stateCode],
            'pan' => $pan,
            'constitution' => $constitution,
            'checksumValid' => false,
            'error' => 'GSTIN check digit (15th character) failed GSTN Mod-36 checksum validation. Please re-check for typos.',
        ];
    }

    $baseInfo = [
        'success' => true,
        'valid' => true,
        'checksumValid' => true,
        'gstin' => $gstin,
        'stateCode' => $stateCode,
        'stateName' => $states[$stateCode],
        'pan' => $pan,
        'constitution' => $constitution,
        'entitySerial' => $entitySerial,
        'taxTreatmentVsKogniti' => $taxTreatment,
        'itcEligible' => true,
        'source' => 'gstn_structural_verified',
        'sourceLabel' => 'GSTN Structural & Mod-36 Checksum Verified',
        'legalName' => '',
        'tradeName' => '',
        'status' => 'Format & Checksum Validated',
        'taxpayerType' => 'Regular / Registered Entity',
        'registrationDate' => '',
        'address' => '',
        'cin' => '',
        'businessNature' => [],
        'verifiedOrdersCount' => 0,
    ];

    $dir = gstStorageDir();

    // 1. Check Kogniti Minds Official Company Master (Primary Seller & Bihar Branch)
    $knownCompany = [
        '09AALCK4750F1ZC' => [
            'legalName' => 'KOGNITI MINDS PRIVATE LIMITED',
            'tradeName' => 'Kogniti Minds Private Limited',
            'status' => 'Active',
            'taxpayerType' => 'Regular',
            'constitution' => 'Private Limited Company',
            'cin' => 'U46496UP2024PTC213997',
            'registrationDate' => '2024-12-18',
            'address' => 'Panchsheel Green 2, Greater Noida West, Sector 16B, Gautam Buddha Nagar, Uttar Pradesh - 201306, India',
            'businessNature' => ['Manufacturer', 'Wholesale Business', 'Retail / E-Commerce'],
        ],
        '10AALCK4750F1ZT' => [
            'legalName' => 'KOGNITI MINDS PRIVATE LIMITED',
            'tradeName' => 'Kogniti Minds Private Limited (Bihar Branch)',
            'status' => 'Active',
            'taxpayerType' => 'Regular',
            'constitution' => 'Private Limited Company',
            'cin' => 'U46496UP2024PTC213997',
            'address' => 'Bihar Regional Distribution & Commercial Unit, Bihar, India',
            'businessNature' => ['Wholesale Business', 'Distribution'],
        ],
    ];

    $cmFile = $dir . '/company_master.json';
    if (file_exists($cmFile)) {
        $cm = json_decode((string)@file_get_contents($cmFile), true);
        if (is_array($cm) && !empty($cm['gstin'])) {
            $cmGst = strtoupper(trim((string)$cm['gstin']));
            if ($cmGst === $gstin) {
                $knownCompany[$gstin] = array_merge($knownCompany[$gstin] ?? [], [
                    'legalName' => (string)($cm['legal_name'] ?? 'KOGNITI MINDS PRIVATE LIMITED'),
                    'tradeName' => (string)($cm['trade_name'] ?? $cm['legal_name'] ?? 'Kogniti Minds Private Limited'),
                    'status' => 'Active',
                    'taxpayerType' => 'Regular',
                    'cin' => (string)($cm['cin'] ?? 'U46496UP2024PTC213997'),
                    'address' => trim(($cm['address_line_1'] ?? '') . ', ' . ($cm['city'] ?? '') . ', ' . ($cm['state'] ?? '') . ' - ' . ($cm['pincode'] ?? ''), ', '),
                ]);
            }
        }
    }

    if (isset($knownCompany[$gstin])) {
        return array_merge($baseInfo, $knownCompany[$gstin], [
            'source' => 'kogniti_official_master',
            'sourceLabel' => 'Verified Kogniti Minds Official Corporate Registry',
            'verifiedKognitiPartner' => true,
        ]);
    }

    // 2. Check Kogniti Verified B2B Business Registry (Non-sensitive public fields only)
    $b2bFile = $dir . '/b2b_businesses.json';
    if (file_exists($b2bFile)) {
        $businesses = json_decode((string)@file_get_contents($b2bFile), true);
        if (is_array($businesses)) {
            foreach ($businesses as $biz) {
                if (!is_array($biz)) continue;
                if (strtoupper(trim((string)($biz['gstin'] ?? ''))) === $gstin) {
                    $bAddr = $biz['shippingAddress'] ?? ($biz['billingAddress'] ?? []);
                    $addrParts = array_filter([
                        $bAddr['street'] ?? '',
                        $bAddr['city'] ?? '',
                        $bAddr['state'] ?? '',
                        $bAddr['pincode'] ?? '',
                    ]);
                    $b2bOrdersFile = $dir . '/b2b_orders.json';
                    $ordCount = 0;
                    if (file_exists($b2bOrdersFile)) {
                        $b2bOrders = json_decode((string)@file_get_contents($b2bOrdersFile), true) ?: [];
                        foreach ($b2bOrders as $bo) {
                            if (strtoupper(trim((string)($bo['gstin'] ?? ''))) === $gstin) $ordCount++;
                        }
                    }
                    $kycSt = strtolower((string)($biz['verificationStatus'] ?? 'verified'));
                    return array_merge($baseInfo, [
                        'legalName' => (string)($biz['companyName'] ?? 'Verified Registered Business'),
                        'tradeName' => (string)($biz['companyName'] ?? ''),
                        'status' => ($kycSt === 'rejected') ? 'Rejected in KYC' : 'Active (Verified B2B Entity)',
                        'taxpayerType' => 'Regular B2B Registered',
                        'address' => implode(', ', $addrParts),
                        'verifiedOrdersCount' => $ordCount,
                        'verifiedKognitiPartner' => ($kycSt === 'approved' || $kycSt === 'verified'),
                        'source' => 'kogniti_b2b_registry',
                        'sourceLabel' => 'Verified in Kogniti Minds B2B Registry',
                    ]);
                }
            }
        }
    }

    // 3. Optional External Live Government / GSP Lookups (API Setu MeitY -> GSTINCheck -> AppyFlow)
    if (function_exists('curl_init')) {
        // 3a. API Setu (MeitY, Government of India)
        $apiSetuClient = gstResolveKey('APISETU_CLIENT_ID');
        $apiSetuKey = gstResolveKey('APISETU_API_KEY');
        if ($apiSetuClient !== '' && $apiSetuKey !== '') {
            $ch = curl_init('https://apisetu.gov.in/gstn/v2/taxpayers/' . urlencode($gstin));
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 12);
            curl_setopt($ch, CURLOPT_HTTPHEADER, [
                'Accept: application/json',
                'X-APISETU-CLIENTID: ' . $apiSetuClient,
                'X-APISETU-APIKEY: ' . $apiSetuKey,
            ]);
            $resp = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code === 200 && $resp) {
                $d = json_decode($resp, true);
                if (is_array($d) && (!empty($d['lgnm']) || !empty($d['legalName']))) {
                    $addr = $d['pradr']['addr'] ?? [];
                    $fullAddr = is_string($d['address'] ?? null)
                        ? $d['address']
                        : implode(', ', array_filter([
                            $addr['bno'] ?? '', $addr['flno'] ?? '', $addr['bnm'] ?? '',
                            $addr['st'] ?? '', $addr['loc'] ?? '', $addr['dst'] ?? '',
                            $addr['stcd'] ?? '', $addr['pncd'] ?? '',
                        ]));
                    return array_merge($baseInfo, [
                        'legalName' => (string)($d['lgnm'] ?? $d['legalName'] ?? ''),
                        'tradeName' => (string)($d['tradeNam'] ?? $d['tradeName'] ?? $d['lgnm'] ?? ''),
                        'status' => (string)($d['sts'] ?? $d['status'] ?? 'Active'),
                        'taxpayerType' => (string)($d['dty'] ?? $d['taxpayerType'] ?? 'Regular'),
                        'constitution' => (string)($d['ctb'] ?? $baseInfo['constitution']),
                        'registrationDate' => (string)($d['rgdt'] ?? ''),
                        'address' => $fullAddr,
                        'businessNature' => is_array($d['nba'] ?? null) ? $d['nba'] : [],
                        'source' => 'live_govt_apisetu',
                        'sourceLabel' => 'Verified Live via API Setu (MeitY, Govt of India)',
                    ]);
                }
            }
        }

        // 3b. GSTINCheck GSP API
        $gstinCheckKey = gstResolveKey('GSTIN_CHECK_API_KEY');
        if ($gstinCheckKey !== '') {
            $ch = curl_init('https://sheet.gstincheck.co.in/check/' . urlencode($gstinCheckKey) . '/' . urlencode($gstin));
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 12);
            $resp = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code === 200 && $resp) {
                $parsed = json_decode($resp, true);
                if (is_array($parsed) && empty($parsed['error']) && !empty($parsed['data'])) {
                    $d = $parsed['data'];
                    $addr = $d['pradr']['addr'] ?? [];
                    $fullAddr = implode(', ', array_filter([
                        $addr['bno'] ?? '', $addr['flno'] ?? '', $addr['bnm'] ?? '',
                        $addr['st'] ?? '', $addr['loc'] ?? '', $addr['dst'] ?? '',
                        $addr['stcd'] ?? '', $addr['pncd'] ?? '',
                    ]));
                    return array_merge($baseInfo, [
                        'legalName' => (string)($d['lgnm'] ?? ''),
                        'tradeName' => (string)($d['tradeNam'] ?? $d['lgnm'] ?? ''),
                        'status' => (string)($d['sts'] ?? 'Active'),
                        'taxpayerType' => (string)($d['dty'] ?? 'Regular'),
                        'constitution' => (string)($d['ctb'] ?? $baseInfo['constitution']),
                        'registrationDate' => (string)($d['rgdt'] ?? ''),
                        'address' => $fullAddr,
                        'businessNature' => is_array($d['nba'] ?? null) ? $d['nba'] : [],
                        'source' => 'live_gstn_gsp_api',
                        'sourceLabel' => 'Live GSTN Taxpayer Registry Verified (GSP)',
                    ]);
                }
            }
        }

        // 3c. AppyFlow GST API
        $appyKey = gstResolveKey('APPYFLOW_GST_KEY');
        if ($appyKey !== '') {
            $ch = curl_init('https://appyflow.in/api/verifyGST');
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 12);
            curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode(['gstNo' => $gstin, 'key_secret' => $appyKey]));
            $resp = curl_exec($ch);
            $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            if ($code === 200 && $resp) {
                $parsed = json_decode($resp, true);
                $d = $parsed['taxpayerInfo'] ?? null;
                if (is_array($d) && empty($parsed['error']) && !empty($d['lgnm'])) {
                    $addr = $d['pradr']['addr'] ?? [];
                    $fullAddr = implode(', ', array_filter([
                        $addr['bno'] ?? '', $addr['flno'] ?? '', $addr['bnm'] ?? '',
                        $addr['st'] ?? '', $addr['loc'] ?? '', $addr['dst'] ?? '',
                        $addr['stcd'] ?? '', $addr['pncd'] ?? '',
                    ]));
                    return array_merge($baseInfo, [
                        'legalName' => (string)($d['lgnm'] ?? ''),
                        'tradeName' => (string)($d['tradeNam'] ?? $d['lgnm'] ?? ''),
                        'status' => (string)($d['sts'] ?? 'Active'),
                        'taxpayerType' => (string)($d['dty'] ?? 'Regular'),
                        'constitution' => (string)($d['ctb'] ?? $baseInfo['constitution']),
                        'registrationDate' => (string)($d['rgdt'] ?? ''),
                        'address' => $fullAddr,
                        'businessNature' => is_array($d['nba'] ?? null) ? $d['nba'] : [],
                        'source' => 'live_gstn_gsp_api',
                        'sourceLabel' => 'Live GSTN Taxpayer Registry Verified (GSP)',
                    ]);
                }
            }
        }
    }

    return $baseInfo;
}

function gstIsAdmin() {
    $all = [];
    if (function_exists('getallheaders')) {
        foreach ((array)@getallheaders() as $k => $v) $all[strtolower((string)$k)] = (string)$v;
    }
    $roleHdr = strtolower($all['x-admin-role'] ?? $_SERVER['HTTP_X_ADMIN_ROLE'] ?? $_GET['admin_role'] ?? '');
    $auth = strtolower($all['authorization'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? '');
    return ($roleHdr === 'super_admin' || $roleHdr === 'admin' || strpos($auth, 'super_admin') !== false || strpos($auth, 'admin') !== false);
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string)($_GET['action'] ?? 'verify')));

if ($method === 'GET' && $action === 'settings') {
    if (!gstIsAdmin()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized']);
        exit;
    }
    echo json_encode([
        'success' => true,
        'gspConfigured' => gstAnyGspConfigured(),
        'apisetuClientId' => gstResolveKey('APISETU_CLIENT_ID'),
        'apisetuApiKeyMasked' => gstMaskKey(gstResolveKey('APISETU_API_KEY')),
        'gstinCheckApiKeyMasked' => gstMaskKey(gstResolveKey('GSTIN_CHECK_API_KEY')),
        'appyflowKeyMasked' => gstMaskKey(gstResolveKey('APPYFLOW_GST_KEY')),
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

if ($method === 'POST' && $action === 'save_settings') {
    if (!gstIsAdmin()) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Unauthorized']);
        exit;
    }
    $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $dir = gstStorageDir();
    @file_put_contents($dir . '/.htaccess', "Order Allow,Deny\nDeny from all\n");
    $existing = gstResolveVault();
    $updated = array_merge($existing, [
        'APISETU_CLIENT_ID' => isset($body['apisetuClientId']) ? trim((string)$body['apisetuClientId']) : ($existing['APISETU_CLIENT_ID'] ?? ''),
        'APISETU_API_KEY' => (!empty($body['apisetuApiKey']) ? trim((string)$body['apisetuApiKey']) : ($existing['APISETU_API_KEY'] ?? '')),
        'GSTIN_CHECK_API_KEY' => (!empty($body['gstinCheckApiKey']) ? trim((string)$body['gstinCheckApiKey']) : ($existing['GSTIN_CHECK_API_KEY'] ?? '')),
        'APPYFLOW_GST_KEY' => (!empty($body['appyflowKey']) ? trim((string)$body['appyflowKey']) : ($existing['APPYFLOW_GST_KEY'] ?? '')),
        'UPDATED_AT' => gmdate('c'),
    ]);
    $vf = $dir . '/.gstin_secrets.json';
    $tmp = $vf . '.tmp.' . uniqid('', true);
    @file_put_contents($tmp, json_encode($updated, JSON_PRETTY_PRINT), LOCK_EX);
    @rename($tmp, $vf);
    @chmod($vf, 0600);
    echo json_encode([
        'success' => true,
        'gspConfigured' => gstAnyGspConfigured(),
        'apisetuClientId' => $updated['APISETU_CLIENT_ID'],
        'apisetuApiKeyMasked' => gstMaskKey($updated['APISETU_API_KEY']),
        'gstinCheckApiKeyMasked' => gstMaskKey($updated['GSTIN_CHECK_API_KEY']),
        'appyflowKeyMasked' => gstMaskKey($updated['APPYFLOW_GST_KEY']),
        'message' => 'Live GSTN / GSP credentials saved securely on server.',
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

$gstinInput = '';
if ($method === 'POST') {
    $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
    $gstinInput = (string)($body['gstin'] ?? $_GET['gstin'] ?? '');
} else {
    $gstinInput = (string)($_GET['gstin'] ?? '');
}

$res = gstVerifyDetailed($gstinInput);
$res['gspConfigured'] = gstAnyGspConfigured();
echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
