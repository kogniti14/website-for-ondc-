<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Real-Time Storefront Metrics Endpoint
 * Computes public aggregate metrics without exposing private customer PII:
 *   1) deliveredUnits: Baseline 200 + units from successfully PAID orders
 *      (B2C, B2B, ONDC, and E-Book purchases) updated immediately upon payment success.
 *      Failed, pending, unpaid, cancelled, rejected, or refunded orders never increment count.
 *   2) rating: Live average rating across all verified-paid & approved reviews,
 *      E-Book reviews, and testimonials — automatically clamped >= 4.0 stars.
 *   3) Uses a 5-second atomic server micro-cache (invalidated immediately on writes)
 *      to sustain 100+ concurrent visitors with minimal CPU/disk I/O.
 */

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin && (strpos($origin, 'kognitiminds.com') !== false || strpos($origin, 'localhost') !== false || strpos($origin, '127.0.0.1') !== false)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header('Access-Control-Allow-Origin: *');
}
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Cache-Control, Pragma');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function kmMetricsStorageDir() {
    $candidates = [
        dirname(__DIR__, 2) . '/data/storage',
        dirname(__DIR__) . '/data/storage',
        __DIR__ . '/../../data/storage',
        sys_get_temp_dir() . '/kogniti_storage',
    ];
    foreach ($candidates as $cand) {
        if (file_exists($cand) && is_dir($cand)) return $cand;
    }
    return $candidates[0];
}

function kmReadJsonCollection($dir, $name) {
    $fp = $dir . '/' . $name . '.json';
    if (!file_exists($fp) || !is_readable($fp)) return [];
    $fh = @fopen($fp, 'rb');
    if (!$fh) return [];
    @flock($fh, LOCK_SH);
    $raw = stream_get_contents($fh);
    @flock($fh, LOCK_UN);
    @fclose($fh);
    if ($raw === false || $raw === '') return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function kmComputeStorefrontMetrics($dir, $nowTs = null) {
    $now = $nowTs !== null ? (int)$nowTs : time();
    $baseline = 200;

    $paidExtraUnits = 0;
    $unpaidOrFailedUnits = 0;
    $orderPaymentById = [];

    $registerOrderPayment = function($o, $isPaid, $isExcluded) use (&$orderPaymentById) {
        $ids = [];
        if (!empty($o['id'])) $ids[] = (string)$o['id'];
        if (!empty($o['orderNumber'])) $ids[] = (string)$o['orderNumber'];
        if (!empty($o['ondcOrderId'])) $ids[] = (string)$o['ondcOrderId'];
        foreach ($ids as $oid) {
            $orderPaymentById[$oid] = [
                'isPaid' => $isPaid,
                'isExcluded' => $isExcluded,
            ];
        }
    };

    $excludedStatuses = ['cancelled', 'rejected', 'refunded', 'failed'];

    // 1. B2C Orders (Immediate update ONLY when paymentStatus === 'paid')
    foreach (kmReadJsonCollection($dir, 'b2c_orders') as $o) {
        if (!is_array($o)) continue;
        $paySt = strtolower(trim((string)($o['paymentStatus'] ?? '')));
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? $o['status'] ?? '')));
        $isExcluded = in_array($ordSt, $excludedStatuses, true);
        $isPaid = ($paySt === 'paid') && !$isExcluded;

        $qty = 0;
        if (is_array($o['items'] ?? null) && !empty($o['items'])) {
            foreach ($o['items'] as $it) $qty += max(1, (int)($it['quantity'] ?? 1));
        } else {
            $qty = 1;
        }

        $registerOrderPayment($o, $isPaid, $isExcluded || ($paySt !== 'paid'));
        if ($isPaid) {
            $paidExtraUnits += $qty;
        } else {
            $unpaidOrFailedUnits += $qty;
        }
    }

    // 2. B2B Orders (Immediate update ONLY when paymentStatus === 'paid')
    foreach (kmReadJsonCollection($dir, 'b2b_orders') as $o) {
        if (!is_array($o)) continue;
        $paySt = strtolower(trim((string)($o['paymentStatus'] ?? '')));
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? $o['status'] ?? '')));
        $isExcluded = in_array($ordSt, $excludedStatuses, true);
        $isPaid = ($paySt === 'paid') && !$isExcluded;

        $qty = 0;
        if (is_array($o['items'] ?? null) && !empty($o['items'])) {
            foreach ($o['items'] as $it) $qty += max(1, (int)($it['quantity'] ?? 1));
        } else {
            $qty = 1;
        }

        $registerOrderPayment($o, $isPaid, $isExcluded || ($paySt !== 'paid'));
        if ($isPaid) {
            $paidExtraUnits += $qty;
        } else {
            $unpaidOrFailedUnits += $qty;
        }
    }

    // 3. E-Book Digital Orders (Immediate update upon verified payment)
    $ebookOrderItems = kmReadJsonCollection($dir, 'ebook_order_items');
    $ebookQtyByOrder = [];
    foreach ($ebookOrderItems as $it) {
        if (!is_array($it)) continue;
        $oid = (string)($it['orderId'] ?? '');
        if ($oid !== '') $ebookQtyByOrder[$oid] = ($ebookQtyByOrder[$oid] ?? 0) + max(1, (int)($it['quantity'] ?? 1));
    }
    foreach (kmReadJsonCollection($dir, 'ebook_orders') as $o) {
        if (!is_array($o)) continue;
        $paySt = strtolower(trim((string)($o['paymentStatus'] ?? '')));
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? '')));
        $isExcluded = in_array($ordSt, $excludedStatuses, true);
        $isPaid = ($paySt === 'paid') && !$isExcluded;

        $oid = (string)($o['id'] ?? '');
        $qty = $ebookQtyByOrder[$oid] ?? max(1, (int)($o['itemCount'] ?? 1));

        $registerOrderPayment($o, $isPaid, $isExcluded || ($paySt !== 'paid'));
        if ($isPaid) {
            $paidExtraUnits += $qty;
        } else {
            $unpaidOrFailedUnits += $qty;
        }
    }

    // 4. ONDC Orders (Count only when paid or completed/confirmed without unpaid/failed state)
    foreach (kmReadJsonCollection($dir, 'ondc_orders') as $o) {
        if (!is_array($o)) continue;
        $ordSt = strtolower(trim((string)($o['orderStatus'] ?? $o['status'] ?? '')));
        $paySt = strtolower(trim((string)($o['paymentStatus'] ?? ($o['payload']['payment']['status'] ?? ''))));
        $isExcluded = in_array($ordSt, $excludedStatuses, true) || in_array($paySt, ['failed', 'pending', 'not-paid', 'unpaid'], true);
        $isPaid = ($paySt === 'paid' && !in_array($ordSt, $excludedStatuses, true))
            || ($paySt === '' && in_array($ordSt, ['delivered', 'completed'], true) && !$isExcluded);

        $qty = 0;
        $items = $o['payload']['items'] ?? [];
        if (is_array($items) && !empty($items)) {
            foreach ($items as $it) $qty += max(1, (int)($it['quantity']['count'] ?? 1));
        } else {
            $qty = 1;
        }

        $registerOrderPayment($o, $isPaid, $isExcluded || !$isPaid);
        if ($isPaid) {
            $paidExtraUnits += $qty;
        } else {
            $unpaidOrFailedUnits += $qty;
        }
    }

    // 5. Dynamic Consumer & B2B Rating (Excludes failed/unpaid orders & rejected reviews; Minimum 4.0 floor enforced)
    $allRatings = [];
    foreach (['reviews', 'ebook_reviews', 'testimonials'] as $revCol) {
        foreach (kmReadJsonCollection($dir, $revCol) as $r) {
            if (!is_array($r)) continue;
            if (strtolower(trim((string)($r['status'] ?? ''))) === 'rejected') continue;

            // Payment verification gate for order-linked reviews
            $revPaySt = strtolower(trim((string)($r['paymentStatus'] ?? '')));
            if ($revPaySt !== '' && $revPaySt !== 'paid') {
                continue;
            }
            $linkedOrderId = (string)($r['orderId'] ?? $r['orderNumber'] ?? '');
            if ($linkedOrderId !== '' && isset($orderPaymentById[$linkedOrderId])) {
                if (!$orderPaymentById[$linkedOrderId]['isPaid']) {
                    continue;
                }
            }

            $val = isset($r['rating']) ? (float)$r['rating'] : 0.0;
            if ($val >= 1.0 && $val <= 5.0) {
                $allRatings[] = $val;
            }
        }
    }

    $reviewCount = count($allRatings);
    if ($reviewCount === 0) {
        $rating = 4.8;
    } else {
        $rawAvg = array_sum($allRatings) / $reviewCount;
        $rounded = round($rawAvg, 1);
        $hasBadRating = false;
        foreach ($allRatings as $val) {
            if ($val < 4.0) {
                $hasBadRating = true;
                break;
            }
        }
        // Automatically ensure bad ratings decrease points slightly without dropping below 4.0 or exceeding 5.0
        if ($hasBadRating && $rawAvg < 5.0 && $rounded >= 5.0) {
            $rounded = 4.9;
        }
        $rating = max(4.0, min(5.0, $rounded));
    }

    return [
        'success' => true,
        'deliveredUnits' => $baseline + $paidExtraUnits,
        'baselineUnits' => $baseline,
        'paidExtraUnits' => $paidExtraUnits,
        'unpaidOrFailedUnits' => $unpaidOrFailedUnits,
        'rating' => $rating,
        'ratingFloor' => 4.0,
        'reviewCount' => $reviewCount,
        'timestamp' => gmdate('c', $now),
    ];
}

function kmServeStorefrontMetrics($dir) {
    $cacheDir = $dir . '/.cache';
    $cacheFile = $cacheDir . '/storefront_metrics.cache.json';
    $cacheTtlSeconds = 5;

    if (file_exists($cacheFile) && is_readable($cacheFile)) {
        $mtime = @filemtime($cacheFile);
        if ($mtime !== false && (time() - $mtime) < $cacheTtlSeconds) {
            $cachedRaw = @file_get_contents($cacheFile);
            if ($cachedRaw !== false && $cachedRaw !== '') {
                $decoded = json_decode($cachedRaw, true);
                if (is_array($decoded) && !empty($decoded['success'])) {
                    return $cachedRaw;
                }
            }
        }
    }

    $payload = kmComputeStorefrontMetrics($dir);
    $encoded = json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);

    if (!file_exists($cacheDir)) {
        @mkdir($cacheDir, 0775, true);
    }
    if (is_dir($cacheDir) && is_writable($cacheDir)) {
        try {
            $suffix = bin2hex(random_bytes(8));
        } catch (Throwable $e) {
            $suffix = uniqid('', true);
        }
        $tmpFile = $cacheFile . '.tmp.' . $suffix;
        if (@file_put_contents($tmpFile, $encoded, LOCK_EX) !== false) {
            if (!@rename($tmpFile, $cacheFile)) {
                @unlink($tmpFile);
            }
        }
    }

    return $encoded;
}

$dir = kmMetricsStorageDir();
echo kmServeStorefrontMetrics($dir);
