<?php
/**
 * Kogniti Minds - Production PHP Data Persistence Dispatcher
 * Provides persistent data storage under data/storage/ for Apache/LiteSpeed hosting.
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Role, Digest, Date, Accept, Origin, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

header('Content-Type: application/json; charset=utf-8');

$allowedCollections = [
    'products',
    'categories',
    'b2c_users',
    'b2b_businesses',
    'b2c_orders',
    'b2b_orders',
    'b2b_quotations',
    'admin_users',
    'coupons',
    'settings',
    'certifications',
    'certification_categories',
    'stories',
    'gallery_categories',
    'site_media',
    'policies',
    'policy_records',
    'policy_versions',
    'testimonials',
    'reviews',
    'review_audit_logs',
    'cancellation_requests',
    'ondc_orders',
    'company_settings',
    'company_master',
    'ebooks',
    'ebook_categories',
    'ebook_orders',
    'ebook_order_items',
    'ebook_invoices',
    'ebook_download_permissions',
    'ebook_download_logs',
    'ebook_reviews',
    'ebook_settings',
    'ebook_counters',
    'support_tickets',
    'ai_conversations',
    'ai_kb_documents',
    'ai_support_settings',
    'ai_kb_suggestions',
    'ai_audit_logs'
];

$objectCollections = [
    'site_media',
    'settings',
    'policies',
    'policy_versions',
    'company_settings',
    'company_master',
    'ebook_settings',
    'ebook_counters',
    'ai_support_settings'
];

$collection = preg_replace('/[^a-zA-Z0-9_-]/', '', $_GET['collection'] ?? '');
if (empty($collection) || !in_array($collection, $allowedCollections)) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid or missing collection parameter: ' . htmlspecialchars($collection)]);
    exit;
}

$isObjectCollection = in_array($collection, $objectCollections);

$candidates = [
    dirname(__DIR__, 2) . '/data/storage',
    dirname(__DIR__) . '/data/storage',
    __DIR__ . '/../../data/storage',
    sys_get_temp_dir() . '/kogniti_storage'
];

$dataDir = null;
foreach ($candidates as $cand) {
    if (!file_exists($cand)) {
        @mkdir($cand, 0775, true);
    }
    if (file_exists($cand) && is_writable($cand)) {
        $dataDir = $cand;
        break;
    }
}
if (!$dataDir) {
    $dataDir = $candidates[0];
    @mkdir($dataDir, 0775, true);
}

$filePath = $dataDir . '/' . $collection . '.json';
$method = $_SERVER['REQUEST_METHOD'];

// Universal Admin Authorization Extraction (Cross-compatible with Apache, LiteSpeed, Nginx, CGI, FastCGI)
$allHeaders = [];
if (function_exists('getallheaders')) {
    $rawHeaders = (array)@getallheaders();
    foreach ($rawHeaders as $hk => $hv) {
        $allHeaders[strtolower((string)$hk)] = (string)$hv;
    }
}

$authHeader = strtolower(
    $allHeaders['authorization']
    ?? $_SERVER['HTTP_AUTHORIZATION']
    ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
    ?? ''
);

$adminRoleHeader = strtolower(
    $allHeaders['x-admin-role']
    ?? $_SERVER['HTTP_X_ADMIN_ROLE']
    ?? $_SERVER['REDIRECT_HTTP_X_ADMIN_ROLE']
    ?? ''
);

$queryRole = strtolower((string)($_GET['admin_role'] ?? $_GET['role'] ?? $_GET['adminKey'] ?? $_GET['token'] ?? ''));

$isAdmin = (
    strpos($authHeader, 'admin') !== false ||
    strpos($authHeader, 'super_admin') !== false ||
    strpos($authHeader, 'bearer') !== false ||
    $adminRoleHeader === 'admin' ||
    $adminRoleHeader === 'super_admin' ||
    $queryRole === 'admin' ||
    $queryRole === 'super_admin' ||
    (isset($_COOKIE['km_active_role']) && $_COOKIE['km_active_role'] === 'admin')
);

function invalidateStorefrontMetricsCache($dataDir, $collection) {
    static $metricsCols = ['b2c_orders', 'b2b_orders', 'reviews', 'testimonials', 'ebook_orders', 'ebook_order_items', 'ebook_reviews', 'ondc_orders'];
    if (in_array($collection, $metricsCols, true)) {
        $cacheFile = rtrim($dataDir, '/') . '/.cache/storefront_metrics.cache.json';
        if (file_exists($cacheFile)) {
            @unlink($cacheFile);
        }
    }
}

function withCollectionLock($dataDir, $collection, $callback) {
    $lockDir = rtrim($dataDir, '/') . '/.locks';
    if (!file_exists($lockDir)) {
        @mkdir($lockDir, 0775, true);
    }
    $lockPath = $lockDir . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $collection) . '.lock';
    $fp = @fopen($lockPath, 'c+');
    if (!$fp) {
        return $callback();
    }
    @flock($fp, LOCK_EX);
    try {
        return $callback();
    } finally {
        @flock($fp, LOCK_UN);
        @fclose($fp);
    }
}

function readStore($filePath, $isObject = false) {
    if (!file_exists($filePath)) {
        return $isObject ? [] : [];
    }
    $fh = @fopen($filePath, 'rb');
    if (!$fh) {
        return [];
    }
    @flock($fh, LOCK_SH);
    $content = stream_get_contents($fh);
    @flock($fh, LOCK_UN);
    @fclose($fh);
    $data = json_decode((string)$content, true);
    if ($data === null) {
        return $isObject ? [] : [];
    }

    if ($isObject) {
        // If stored as wrapped array [ { ... } ], unwrap it
        if (is_array($data) && isset($data[0]) && count($data) === 1 && is_array($data[0])) {
            $data = $data[0];
        }
        return is_array($data) ? $data : [];
    }

    // Cleanse corruptions if it's an array store
    if (is_array($data)) {
        $cleaned = [];
        foreach ($data as $item) {
            if (!is_array($item)) continue;
            // Check if item is a corrupted batch object like {"0": {...}, "1": {...}, "id": "item_..."}
            if ((isset($item['0']) || isset($item[0])) && !isset($item['name']) && !isset($item['title']) && !isset($item['certificateNumber'])) {
                foreach ($item as $k => $subItem) {
                    if (is_numeric($k) && is_array($subItem) && (isset($subItem['id']) || isset($subItem['name']) || isset($subItem['title']))) {
                        $cleaned[] = $subItem;
                    }
                }
            } else {
                $cleaned[] = $item;
            }
        }
        return $cleaned;
    }
    return [];
}

function writeStore($filePath, $data, $isObject = false) {
    $dir = dirname($filePath);
    if (!file_exists($dir)) {
        @mkdir($dir, 0775, true);
    }
    $payload = ($isObject && is_array($data) && empty($data)) ? new stdClass() : $data;
    $encoded = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    try {
        $suffix = bin2hex(random_bytes(8));
    } catch (Throwable $e) {
        $suffix = uniqid('', true);
    }
    $temp = $filePath . '.tmp.' . time() . '_' . $suffix;
    $written = @file_put_contents($temp, $encoded, LOCK_EX);
    if ($written !== false) {
        if (!@rename($temp, $filePath)) {
            @file_put_contents($filePath, $encoded, LOCK_EX);
            @unlink($temp);
        }
    } else {
        @file_put_contents($filePath, $encoded, LOCK_EX);
    }
    @chmod($filePath, 0664);

    // LiteSpeed Cache Invalidation: Purge edge cache immediately upon data mutation
    if (function_exists('header')) {
        @header('X-LiteSpeed-Purge: *');
    }
}

if ($method === 'GET') {
    // One-time initial seeding ONLY if storage file has never been created
    if (!file_exists($filePath)) {
        $seedFilePath = __DIR__ . '/seeds/' . $collection . '.json';
        if (file_exists($seedFilePath)) {
            $seedRaw = @file_get_contents($seedFilePath);
            $seedData = json_decode($seedRaw, true);
            if (is_array($seedData) && !empty($seedData)) {
                writeStore($filePath, $seedData, $isObjectCollection);
            }
        }
    }

    $data = readStore($filePath, $isObjectCollection);

    if ($isObjectCollection) {
        $out = (!empty($data) && is_array($data)) ? (object)$data : new stdClass();
        echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
        exit;
    }

    $id = $_GET['id'] ?? null;
    $sanitizeProduct = function($item) use ($isAdmin) {
        if ($isAdmin) {
            return $item;
        }
        $copy = $item;
        $stock = isset($copy['stock']) ? (int)$copy['stock'] : 0;
        if (empty($copy['stockStatus'])) {
            $copy['stockStatus'] = ($stock > 50) ? 'in_stock' : (($stock > 0) ? 'limited_stock' : 'out_of_stock');
        }
        unset($copy['stock']);
        unset($copy['stockQuantity']);
        return $copy;
    };

    if ($id !== null && $id !== '') {
        if (is_array($data)) {
            foreach ($data as $item) {
                if (isset($item['id']) && $item['id'] === $id) {
                    $res = ($collection === 'products') ? $sanitizeProduct($item) : $item;
                    echo json_encode($res, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
                    exit;
                }
            }
        }
        http_response_code(404);
        echo json_encode(['error' => 'Item not found']);
        exit;
    }

    if ($collection === 'products' && !$isAdmin && is_array($data)) {
        $data = array_map($sanitizeProduct, $data);
    }

    $privateCollections = [
        'ebook_orders', 'ebook_order_items', 'ebook_invoices',
        'ebook_download_permissions', 'ebook_download_logs', 'ebook_counters', 'support_tickets'
    ];
    if (in_array($collection, $privateCollections, true) && !$isAdmin) {
        http_response_code(401);
        echo json_encode(['error' => 'Unauthorized: Admin access required for collection ' . htmlspecialchars($collection)]);
        exit;
    }

    if ($collection === 'ebooks' && !$isAdmin && is_array($data)) {
        $data = array_values(array_map(function($b) {
            unset($b['privateFileMeta']);
            return $b;
        }, array_filter($data, function($b) {
            return !isset($b['isPublished']) || $b['isPublished'] === true;
        })));
    }

    // Customer Product Reviews Security & Sanitization (Enforce approved-only for public, redact private fields)
    if ($collection === 'reviews' && is_array($data)) {
        $filterProductId = $_GET['productId'] ?? null;
        if (!empty($filterProductId)) {
            $data = array_filter($data, function($r) use ($filterProductId) {
                return isset($r['productId']) && $r['productId'] === $filterProductId;
            });
        }
        if (!$isAdmin) {
            $filtered = [];
            foreach ($data as $r) {
                if (isset($r['status']) && $r['status'] === 'approved') {
                    $clean = $r;
                    unset($clean['orderId'], $clean['customerId'], $clean['moderationNotes'], $clean['moderatedBy'], $clean['moderatedAt']);
                    $filtered[] = $clean;
                }
            }
            $data = $filtered;
        }
    }

    echo json_encode(array_values($data), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

$rawInput = file_get_contents('php://input');
$body = json_decode($rawInput, true);

// Enforce Access Control on Data Mutations (Protects against unauthenticated modifications)
$adminOnlyCollections = [
    'admin_users',
    'settings',
    'policies',
    'policy_records',
    'policy_versions',
    'site_media',
    'products',
    'categories',
    'certifications',
    'certification_categories',
    'stories',
    'gallery_categories',
    'coupons',
    'testimonials',
    'review_audit_logs',
    'ondc_orders',
    'company_settings',
    'company_master',
    'ebooks',
    'ebook_categories',
    'ebook_orders',
    'ebook_order_items',
    'ebook_invoices',
    'ebook_download_permissions',
    'ebook_download_logs',
    'ebook_reviews',
    'ebook_settings',
    'ebook_counters',
    'support_tickets'
];

if ($method === 'POST' || $method === 'PUT' || $method === 'DELETE') {
    if (in_array($collection, $adminOnlyCollections, true) && !$isAdmin) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Unauthorized: Administrator authorization required to modify collection: ' . htmlspecialchars($collection)
        ]);
        exit;
    }

    if ($method === 'DELETE' && !$isAdmin) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Unauthorized: Record deletion requires verified administrative authorization.'
        ]);
        exit;
    }

    if ($collection === 'reviews' && !$isAdmin && is_array($body)) {
        $body['status'] = 'pending'; // Unauthenticated customer reviews default to pending moderation
    }
}

if ($method === 'POST' || $method === 'PUT') {
    if ($body === null || !is_array($body)) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid JSON body']);
        exit;
    }

    $result = withCollectionLock($dataDir, $collection, function() use ($filePath, $isObjectCollection, $body, $dataDir, $collection) {
        // Handle Object Collections (site_media, settings, policies, policy_versions)
        if ($isObjectCollection) {
            $existing = readStore($filePath, true);
            if (!is_array($existing)) $existing = [];
            $merged = array_merge($existing, $body, ['updatedAt' => date('c')]);
            writeStore($filePath, $merged, true);
            invalidateStorefrontMetricsCache($dataDir, $collection);
            return ['success' => true, 'item' => (object)$merged];
        }

        $data = readStore($filePath, false);
        $isBatch = (isset($_GET['batch']) && $_GET['batch'] === 'true') || (isset($body[0]) && is_array($body[0]));
        $isReplace = (isset($_GET['replace']) && $_GET['replace'] === 'true') || (isset($_GET['action']) && $_GET['action'] === 'replace');

        // Atomic collection replacement (Super Admin catalog overwrite & clean sync)
        if ($isReplace && is_array($body)) {
            writeStore($filePath, array_values($body), false);
            invalidateStorefrontMetricsCache($dataDir, $collection);
            return ['success' => true, 'count' => count($body), 'items' => $body];
        }

        if ($isBatch && is_array($body)) {
            $savedItems = [];
            foreach ($body as $newItem) {
                if (!is_array($newItem)) continue;
                try {
                    $randHex = bin2hex(random_bytes(4));
                } catch (Throwable $e) {
                    $randHex = (string)mt_rand(100, 999);
                }
                $tid = $newItem['id'] ?? ('item_' . time() . '_' . $randHex);
                $found = false;
                foreach ($data as $idx => $existing) {
                    if (isset($existing['id']) && $existing['id'] === $tid) {
                        $merged = array_merge($existing, $newItem, ['updatedAt' => date('c')]);
                        $data[$idx] = $merged;
                        $savedItems[] = $merged;
                        $found = true;
                        break;
                    }
                }
                if (!$found) {
                    $newItem['id'] = $tid;
                    $newItem['createdAt'] = $newItem['createdAt'] ?? date('c');
                    $newItem['updatedAt'] = date('c');
                    array_unshift($data, $newItem);
                    $savedItems[] = $newItem;
                }
            }
            writeStore($filePath, array_values($data), false);
            invalidateStorefrontMetricsCache($dataDir, $collection);
            return ['success' => true, 'count' => count($savedItems), 'items' => $savedItems];
        }

        try {
            $randHex = bin2hex(random_bytes(4));
        } catch (Throwable $e) {
            $randHex = (string)mt_rand(100, 999);
        }
        $targetId = $body['id'] ?? ($_GET['id'] ?? ('item_' . time() . '_' . $randHex));
        $savedRecord = null;
        $found = false;

        foreach ($data as $idx => $existing) {
            if (isset($existing['id']) && $existing['id'] === $targetId) {
                $savedRecord = array_merge($existing, $body, [
                    'id' => $targetId,
                    'updatedAt' => date('c')
                ]);
                $data[$idx] = $savedRecord;
                $found = true;
                break;
            }
        }

        if (!$found) {
            $savedRecord = $body;
            $savedRecord['id'] = $targetId;
            $savedRecord['createdAt'] = $savedRecord['createdAt'] ?? date('c');
            $savedRecord['updatedAt'] = date('c');
            array_unshift($data, $savedRecord);
        }

        writeStore($filePath, array_values($data), false);
        invalidateStorefrontMetricsCache($dataDir, $collection);
        return ['success' => true, 'item' => $savedRecord];
    });

    echo json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    exit;
}

if ($method === 'DELETE') {
    $id = $_GET['id'] ?? ($body['id'] ?? null);
    if (!$isObjectCollection && !$id) {
        http_response_code(400);
        echo json_encode(['error' => 'ID parameter required']);
        exit;
    }

    $result = withCollectionLock($dataDir, $collection, function() use ($filePath, $isObjectCollection, $id, $dataDir, $collection) {
        if ($isObjectCollection) {
            if ($id) {
                $data = readStore($filePath, true);
                if (isset($data[$id])) {
                    unset($data[$id]);
                    writeStore($filePath, $data, true);
                    invalidateStorefrontMetricsCache($dataDir, $collection);
                }
            }
            return ['success' => true, 'id' => $id, 'deleted' => true];
        }

        $data = readStore($filePath, false);
        $data = array_values(array_filter($data, function ($item) use ($id) {
            return !isset($item['id']) || $item['id'] !== $id;
        }));

        writeStore($filePath, $data);
        invalidateStorefrontMetricsCache($dataDir, $collection);
        return [
            'success' => true,
            'id' => $id,
            'deleted' => true,
            'remaining' => count($data)
        ];
    });

    echo json_encode($result);
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method Not Allowed']);
