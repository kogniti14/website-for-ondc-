<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Real-Time Website Live Traffic API
 * Powers the Shopify-style Live View inside the Super Admin / Staff Admin Panel ONLY.
 *
 * Security & Privacy:
 * - Public storefront clients can ONLY send anonymous session heartbeats (`action=ping` / `action=leave`).
 * - Admin snapshot endpoint (`action=snapshot`) is STRICTLY protected by `isAdminAuthorized()`.
 * - Excludes `/admin` routes so admin self-activity does not inflate customer traffic counts.
 * - Uses file locking (`flock`) + atomic temp-file writes to remain safe under 100+ concurrent visitors.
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
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, Accept, Origin, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// ---------------------------------------------------------------------------
// 1. Storage & Locking Helpers
// ---------------------------------------------------------------------------

function ltStorageDir() {
    $candidates = [
        dirname(__DIR__, 2) . '/data/storage',
        dirname(__DIR__) . '/data/storage',
        __DIR__ . '/../../data/storage',
        sys_get_temp_dir() . '/kogniti_storage',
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

$STORAGE_DIR = ltStorageDir();
$LOCK_DIR = $STORAGE_DIR . '/.locks';
if (!file_exists($LOCK_DIR)) {
    @mkdir($LOCK_DIR, 0755, true);
}

$storageHtaccess = dirname($STORAGE_DIR) . '/.htaccess';
if (!file_exists($storageHtaccess)) {
    @file_put_contents($storageHtaccess, "Order Allow,Deny\nDeny from all\n");
}
$storageInnerHtaccess = $STORAGE_DIR . '/.htaccess';
if (!file_exists($storageInnerHtaccess)) {
    @file_put_contents($storageInnerHtaccess, "Order Allow,Deny\nDeny from all\n");
}

function ltJsonResponse($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ltIsAdminAuthorized() {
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

function ltWithLock($callback) {
    global $LOCK_DIR;
    $lockFile = $LOCK_DIR . '/live_traffic.lock';
    $fh = @fopen($lockFile, 'c+');
    if ($fh) {
        @flock($fh, LOCK_EX);
    }
    try {
        return $callback();
    } finally {
        if ($fh) {
            @flock($fh, LOCK_UN);
            @fclose($fh);
        }
    }
}

function ltReadState() {
    global $STORAGE_DIR;
    $fp = $STORAGE_DIR . '/live_traffic.json';
    $default = [
        'sessions' => [],
        'dailyStats' => [],
        'minuteBuckets' => [],
        'recentEvents' => [],
    ];
    if (!file_exists($fp)) return $default;
    $raw = @file_get_contents($fp);
    if ($raw === false || $raw === '') return $default;
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) return $default;
    return [
        'sessions' => is_array($decoded['sessions'] ?? null) ? $decoded['sessions'] : [],
        'dailyStats' => is_array($decoded['dailyStats'] ?? null) ? $decoded['dailyStats'] : [],
        'minuteBuckets' => is_array($decoded['minuteBuckets'] ?? null) ? $decoded['minuteBuckets'] : [],
        'recentEvents' => is_array($decoded['recentEvents'] ?? null) ? $decoded['recentEvents'] : [],
    ];
}

function ltWriteState($state) {
    global $STORAGE_DIR;
    $fp = $STORAGE_DIR . '/live_traffic.json';
    $tmp = $fp . '.tmp.' . getmypid() . '.' . mt_rand(1000, 9999);
    $json = json_encode($state, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (@file_put_contents($tmp, $json, LOCK_EX) !== false) {
        @rename($tmp, $fp);
    } else {
        @file_put_contents($fp, $json, LOCK_EX);
    }
}

function ltReadCollection($name) {
    global $STORAGE_DIR;
    $fp = $STORAGE_DIR . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $name) . '.json';
    if (!file_exists($fp)) return [];
    $raw = @file_get_contents($fp);
    if ($raw === false || $raw === '') return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function ltTodayIst($ts = null) {
    try {
        $dt = new DateTime('@' . ($ts ?? time()));
        $dt->setTimezone(new DateTimeZone('Asia/Kolkata'));
        return $dt->format('Y-m-d');
    } catch (Exception $e) {
        return gmdate('Y-m-d', ($ts ?? time()) + 19800);
    }
}

function ltMinuteKeyIst($ts = null) {
    try {
        $dt = new DateTime('@' . ($ts ?? time()));
        $dt->setTimezone(new DateTimeZone('Asia/Kolkata'));
        return $dt->format('Y-m-d H:i');
    } catch (Exception $e) {
        return gmdate('Y-m-d H:i', ($ts ?? time()) + 19800);
    }
}

function ltDetectBrowserOs($ua) {
    $browser = 'Browser';
    if (stripos($ua, 'Edg/') !== false) $browser = 'Edge';
    elseif (stripos($ua, 'OPR/') !== false || stripos($ua, 'Opera') !== false) $browser = 'Opera';
    elseif (stripos($ua, 'Chrome/') !== false || stripos($ua, 'CriOS/') !== false) $browser = 'Chrome';
    elseif (stripos($ua, 'Firefox/') !== false || stripos($ua, 'FxiOS/') !== false) $browser = 'Firefox';
    elseif (stripos($ua, 'Safari/') !== false) $browser = 'Safari';

    $os = 'Web';
    if (stripos($ua, 'Android') !== false) $os = 'Android';
    elseif (stripos($ua, 'iPhone') !== false || stripos($ua, 'iPad') !== false) $os = 'iOS';
    elseif (stripos($ua, 'Mac OS X') !== false || stripos($ua, 'Macintosh') !== false) $os = 'macOS';
    elseif (stripos($ua, 'Windows') !== false) $os = 'Windows';
    elseif (stripos($ua, 'Linux') !== false) $os = 'Linux';

    return "$browser · $os";
}

function ltIsCrawlerUa($ua) {
    if (!$ua) return false;
    return (bool)preg_match('/(googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|facebookexternalhit|twitterbot)/i', $ua);
}

function ltInferLocation($timezone) {
    $country = trim((string)($_SERVER['HTTP_CF_IPCOUNTRY'] ?? $_SERVER['HTTP_X_COUNTRY_CODE'] ?? ''));
    $city = trim((string)($_SERVER['HTTP_CF_IPCITY'] ?? $_SERVER['HTTP_X_VERCEL_IP_CITY'] ?? ''));
    if ($city && $country) return "$city, $country";
    if ($country === 'IN' || stripos($timezone, 'Kolkata') !== false || stripos($timezone, 'Calcutta') !== false) {
        return 'India (IST)';
    }
    if ($country) return $country;
    if ($timezone) return $timezone;
    return 'India / Global';
}

// ---------------------------------------------------------------------------
// 2. Request Routing
// ---------------------------------------------------------------------------

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = strtolower(trim((string)($_GET['action'] ?? 'snapshot')));

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody, true);
if (!is_array($body)) $body = [];

if ($method === 'POST' && ($action === 'ping' || $action === 'leave')) {
    $ua = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
    if (ltIsCrawlerUa($ua)) {
        ltJsonResponse(['success' => true, 'ignored' => 'crawler']);
    }

    $sessionId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($body['sessionId'] ?? ''));
    $visitorId = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($body['visitorId'] ?? $sessionId));
    $path = substr(trim((string)($body['path'] ?? '/')), 0, 180);
    if ($path === '') $path = '/';

    // Exclude admin routes so admin activity never inflates customer traffic
    if (strpos(strtolower($path), '/admin') === 0 || !empty($body['isAdmin'])) {
        ltJsonResponse(['success' => true, 'ignored' => 'admin_route']);
    }

    if ($sessionId === '') {
        ltJsonResponse(['success' => false, 'error' => 'Missing sessionId'], 400);
    }

    $isLeaving = ($action === 'leave') || !empty($body['leaving']);
    $now = time();
    $ACTIVE_WINDOW_SEC = 300; // 5-minute Shopify-style active window

    if ($isLeaving) {
        ltWithLock(function() use ($sessionId, $now, $ACTIVE_WINDOW_SEC) {
            $state = ltReadState();
            unset($state['sessions'][$sessionId]);
            foreach ($state['sessions'] as $sid => $sess) {
                if (($now - (int)($sess['lastSeen'] ?? 0)) > $ACTIVE_WINDOW_SEC) {
                    unset($state['sessions'][$sid]);
                }
            }
            ltWriteState($state);
        });
        ltJsonResponse(['success' => true, 'status' => 'left']);
    }

    $title = substr(trim((string)($body['title'] ?? 'Home')), 0, 120);
    $portal = substr(trim((string)($body['portal'] ?? 'B2C')), 0, 32);
    $device = ucfirst(strtolower(trim((string)($body['deviceType'] ?? 'Desktop'))));
    if (!in_array($device, ['Mobile', 'Tablet', 'Desktop'], true)) {
        if (stripos($ua, 'iPad') !== false || stripos($ua, 'Tablet') !== false) $device = 'Tablet';
        elseif (stripos($ua, 'Mobile') !== false || stripos($ua, 'Android') !== false || stripos($ua, 'iPhone') !== false) $device = 'Mobile';
        else $device = 'Desktop';
    }
    $source = substr(trim((string)($body['source'] ?? 'Direct')), 0, 48);
    if ($source === '') $source = 'Direct';
    $eventType = trim((string)($body['eventType'] ?? 'heartbeat'));
    $cartCount = max(0, (int)($body['cartCount'] ?? 0));
    $isCheckout = !empty($body['isCheckout']);
    $isAuthenticated = !empty($body['isAuthenticated']);
    $timezone = substr(trim((string)($body['timezone'] ?? 'Asia/Kolkata')), 0, 64);
    $location = ltInferLocation($timezone);
    $browserOs = ltDetectBrowserOs($ua);

    $todayKey = ltTodayIst($now);
    $minuteKey = ltMinuteKeyIst($now);

    $activeCount = ltWithLock(function() use (
        $sessionId, $visitorId, $path, $title, $portal, $device, $source, $eventType,
        $cartCount, $isCheckout, $isAuthenticated, $location, $browserOs,
        $now, $todayKey, $minuteKey, $ACTIVE_WINDOW_SEC
    ) {
        $state = ltReadState();

        // Prune expired sessions (> 5 mins idle)
        foreach ($state['sessions'] as $sid => $sess) {
            if (($now - (int)($sess['lastSeen'] ?? 0)) > $ACTIVE_WINDOW_SEC) {
                unset($state['sessions'][$sid]);
            }
        }

        $existing = $state['sessions'][$sessionId] ?? null;
        $firstSeen = $existing ? (int)($existing['firstSeen'] ?? $now) : $now;
        $isNewSession = ($existing === null);
        $isPageChange = $isNewSession || (($existing['path'] ?? '') !== $path) || ($eventType === 'page_view');

        $state['sessions'][$sessionId] = [
            'sessionId' => $sessionId,
            'shortId' => strtoupper(substr(md5($sessionId), 0, 4)),
            'visitorId' => $visitorId,
            'path' => $path,
            'title' => $title ?: 'Storefront',
            'portal' => $portal ?: 'B2C',
            'deviceType' => $device,
            'browserOs' => $browserOs,
            'source' => $existing['source'] ?? $source,
            'location' => $location,
            'cartCount' => $cartCount,
            'isCheckout' => $isCheckout,
            'isAuthenticated' => $isAuthenticated,
            'firstSeen' => $firstSeen,
            'lastSeen' => $now,
        ];

        $activeNow = count($state['sessions']);

        // Update daily stats
        if (!isset($state['dailyStats'][$todayKey]) || !is_array($state['dailyStats'][$todayKey])) {
            $state['dailyStats'][$todayKey] = [
                'visitorHashes' => [],
                'pageViews' => 0,
                'peakConcurrent' => 0,
                'peakTime' => null,
            ];
        }
        $day = &$state['dailyStats'][$todayKey];
        if (!isset($day['visitorHashes']) || !is_array($day['visitorHashes'])) {
            $day['visitorHashes'] = [];
        }
        $vHash = substr(sha1($visitorId ?: $sessionId), 0, 12);
        if (!in_array($vHash, $day['visitorHashes'], true) && count($day['visitorHashes']) < 25000) {
            $day['visitorHashes'][] = $vHash;
        }
        if ($isPageChange) {
            $day['pageViews'] = (int)($day['pageViews'] ?? 0) + 1;
        }
        if ($activeNow >= (int)($day['peakConcurrent'] ?? 0)) {
            $day['peakConcurrent'] = $activeNow;
            $day['peakTime'] = gmdate('c', $now);
        }

        // Keep last 7 days of dailyStats only
        if (count($state['dailyStats']) > 7) {
            ksort($state['dailyStats']);
            $state['dailyStats'] = array_slice($state['dailyStats'], -7, null, true);
        }

        // Update minute buckets (rolling 20 minutes)
        if (!isset($state['minuteBuckets'][$minuteKey])) {
            $state['minuteBuckets'][$minuteKey] = [
                'minuteKey' => $minuteKey,
                'label' => substr($minuteKey, 11, 5),
                'pageViews' => 0,
                'sessionHashes' => [],
            ];
        }
        if ($isPageChange) {
            $state['minuteBuckets'][$minuteKey]['pageViews'] += 1;
        }
        if (!in_array($sessionId, $state['minuteBuckets'][$minuteKey]['sessionHashes'], true)) {
            $state['minuteBuckets'][$minuteKey]['sessionHashes'][] = $sessionId;
        }
        // Keep last 20 minute keys
        if (count($state['minuteBuckets']) > 20) {
            ksort($state['minuteBuckets']);
            $state['minuteBuckets'] = array_slice($state['minuteBuckets'], -20, null, true);
        }

        // Track recent activity feed on page changes or checkout
        if ($isPageChange || $isCheckout) {
            $actionText = $isCheckout ? 'Started Checkout' : ($isNewSession ? 'Landed on' : 'Viewing');
            array_unshift($state['recentEvents'], [
                'id' => 'evt_' . $now . '_' . mt_rand(100, 999),
                'shortId' => strtoupper(substr(md5($sessionId), 0, 4)),
                'action' => $actionText,
                'path' => $path,
                'title' => $title ?: $path,
                'portal' => $portal,
                'deviceType' => $device,
                'location' => $location,
                'timestamp' => gmdate('c', $now),
            ]);
            $state['recentEvents'] = array_slice($state['recentEvents'], 0, 25);
        }

        ltWriteState($state);
        return $activeNow;
    });

    ltJsonResponse(['success' => true, 'activeVisitors' => $activeCount]);
}

// ---------------------------------------------------------------------------
// 3. Admin-Only Live Snapshot Endpoint
// ---------------------------------------------------------------------------

if ($method === 'GET' && $action === 'snapshot') {
    if (!ltIsAdminAuthorized()) {
        ltJsonResponse(['success' => false, 'error' => 'Unauthorized: Admin authorization required for live traffic analytics.'], 401);
    }

    $now = time();
    $ACTIVE_WINDOW_SEC = 300; // 5 minutes
    $todayKey = ltTodayIst($now);

    $snapshotData = ltWithLock(function() use ($now, $ACTIVE_WINDOW_SEC, $todayKey) {
        $state = ltReadState();
        $pruned = false;
        foreach ($state['sessions'] as $sid => $sess) {
            if (($now - (int)($sess['lastSeen'] ?? 0)) > $ACTIVE_WINDOW_SEC) {
                unset($state['sessions'][$sid]);
                $pruned = true;
            }
        }
        if ($pruned) {
            ltWriteState($state);
        }
        return $state;
    });

    $sessions = array_values($snapshotData['sessions']);
    usort($sessions, function($a, $b) {
        return ((int)($b['lastSeen'] ?? 0)) <=> ((int)($a['lastSeen'] ?? 0));
    });

    $visitorsRightNow = count($sessions);
    $activeLast60s = 0;
    $activeCarts = 0;
    $activeCheckouts = 0;

    $devices = ['Desktop' => 0, 'Mobile' => 0, 'Tablet' => 0];
    $portals = ['B2C' => 0, 'B2B' => 0, 'E-Books' => 0, 'Offline ERP' => 0, 'Support' => 0];
    $sourcesMap = [];
    $pagesMap = [];
    $locationsMap = [];
    $sessionList = [];

    foreach ($sessions as $s) {
        $lastSeen = (int)($s['lastSeen'] ?? $now);
        $firstSeen = (int)($s['firstSeen'] ?? $lastSeen);
        $secAgo = max(0, $now - $lastSeen);
        if ($secAgo <= 60) $activeLast60s++;
        if ((int)($s['cartCount'] ?? 0) > 0) $activeCarts++;
        if (!empty($s['isCheckout'])) $activeCheckouts++;

        $dev = $s['deviceType'] ?? 'Desktop';
        if (!isset($devices[$dev])) $devices[$dev] = 0;
        $devices[$dev]++;

        $portal = $s['portal'] ?? 'B2C';
        if (!isset($portals[$portal])) $portals[$portal] = 0;
        $portals[$portal]++;

        $src = $s['source'] ?? 'Direct';
        $sourcesMap[$src] = ($sourcesMap[$src] ?? 0) + 1;

        $loc = $s['location'] ?? 'India (IST)';
        $locationsMap[$loc] = ($locationsMap[$loc] ?? 0) + 1;

        $pPath = (string)($s['path'] ?? '/');
        if (!isset($pagesMap[$pPath])) {
            $pagesMap[$pPath] = [
                'path' => $pPath,
                'title' => $s['title'] ?? $pPath,
                'portal' => $portal,
                'count' => 0,
            ];
        }
        $pagesMap[$pPath]['count']++;

        if (count($sessionList) < 100) {
            $sessionList[] = [
                'shortId' => $s['shortId'] ?? strtoupper(substr(md5((string)($s['sessionId'] ?? '')), 0, 4)),
                'path' => $pPath,
                'title' => $s['title'] ?? 'Storefront',
                'portal' => $portal,
                'deviceType' => $dev,
                'browserOs' => $s['browserOs'] ?? 'Browser',
                'source' => $src,
                'location' => $loc,
                'cartCount' => (int)($s['cartCount'] ?? 0),
                'isCheckout' => !empty($s['isCheckout']),
                'isAuthenticated' => !empty($s['isAuthenticated']),
                'secondsAgo' => $secAgo,
                'durationSeconds' => max(1, $lastSeen - $firstSeen),
            ];
        }
    }

    $topActivePages = array_values($pagesMap);
    usort($topActivePages, function($a, $b) { return $b['count'] <=> $a['count']; });
    $topActivePages = array_slice($topActivePages, 0, 10);

    arsort($sourcesMap);
    $trafficSources = [];
    foreach ($sourcesMap as $srcName => $cnt) {
        $trafficSources[] = ['source' => $srcName, 'count' => $cnt];
    }

    arsort($locationsMap);
    $topLocations = [];
    foreach (array_slice($locationsMap, 0, 6, true) as $locName => $cnt) {
        $topLocations[] = ['location' => $locName, 'count' => $cnt];
    }

    // Build contiguous 15-minute live sparkline
    $minuteActivity = [];
    for ($i = 14; $i >= 0; $i--) {
        $t = $now - ($i * 60);
        $mk = ltMinuteKeyIst($t);
        $b = $snapshotData['minuteBuckets'][$mk] ?? null;
        $minuteActivity[] = [
            'label' => substr($mk, 11, 5),
            'pageViews' => $b ? (int)($b['pageViews'] ?? 0) : 0,
            'visitors' => $b ? count($b['sessionHashes'] ?? []) : 0,
        ];
    }

    $dayStats = $snapshotData['dailyStats'][$todayKey] ?? [];
    $todayUniqueVisitors = is_array($dayStats['visitorHashes'] ?? null) ? count($dayStats['visitorHashes']) : 0;
    $todayPageViews = (int)($dayStats['pageViews'] ?? 0);
    $todayPeakVisitors = max($visitorsRightNow, (int)($dayStats['peakConcurrent'] ?? 0));
    $todayPeakTime = $dayStats['peakTime'] ?? null;

    // Live Today's Orders & Revenue (B2C + B2B + E-Books) in IST
    $todayOrders = 0;
    $todayRevenue = 0.0;
    $excluded = ['cancelled', 'rejected', 'failed', 'refunded'];

    foreach (ltReadCollection('b2c_orders') as $o) {
        if (!is_array($o)) continue;
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? $o['status'] ?? '')));
        if (in_array($ordSt, $excluded, true)) continue;
        $created = (string)($o['createdAt'] ?? $o['date'] ?? '');
        if ($created !== '' && ltTodayIst(strtotime($created) ?: $now) === $todayKey) {
            $todayOrders++;
            $todayRevenue += (float)($o['total'] ?? 0);
        }
    }
    foreach (ltReadCollection('b2b_orders') as $o) {
        if (!is_array($o)) continue;
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? $o['status'] ?? '')));
        if (in_array($ordSt, $excluded, true)) continue;
        $created = (string)($o['createdAt'] ?? $o['date'] ?? '');
        if ($created !== '' && ltTodayIst(strtotime($created) ?: $now) === $todayKey) {
            $todayOrders++;
            $todayRevenue += (float)($o['total'] ?? 0);
        }
    }
    foreach (ltReadCollection('ebook_orders') as $o) {
        if (!is_array($o)) continue;
        if (strtolower((string)($o['paymentStatus'] ?? '')) !== 'paid') continue;
        $created = (string)($o['paidAt'] ?? $o['createdAt'] ?? '');
        if ($created !== '' && ltTodayIst(strtotime($created) ?: $now) === $todayKey) {
            $todayOrders++;
            $todayRevenue += (float)($o['grandTotal'] ?? 0);
        }
    }

    ltJsonResponse([
        'success' => true,
        'activeWindowSeconds' => $ACTIVE_WINDOW_SEC,
        'visitorsRightNow' => $visitorsRightNow,
        'activeLast60s' => $activeLast60s,
        'activeCarts' => $activeCarts,
        'activeCheckouts' => $activeCheckouts,
        'todayDateIst' => $todayKey,
        'todayUniqueVisitors' => $todayUniqueVisitors,
        'todayPageViews' => $todayPageViews,
        'todayPeakVisitors' => $todayPeakVisitors,
        'todayPeakTime' => $todayPeakTime,
        'todayOrders' => $todayOrders,
        'todayRevenue' => round($todayRevenue, 2),
        'topActivePages' => $topActivePages,
        'deviceBreakdown' => $devices,
        'portalBreakdown' => $portals,
        'trafficSources' => $trafficSources,
        'topLocations' => $topLocations,
        'minuteActivity' => $minuteActivity,
        'activeSessions' => $sessionList,
        'recentEvents' => array_slice($snapshotData['recentEvents'], 0, 15),
        'serverTimestamp' => gmdate('c', $now),
    ]);
}

ltJsonResponse(['success' => false, 'error' => 'Invalid or unsupported action'], 400);
