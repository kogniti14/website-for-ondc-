<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Real-Time Storefront Metrics Endpoint
 * Computes public aggregate metrics without exposing private customer PII:
 *   1) deliveredUnits: Baseline 200 + units from successfully delivered orders
 *      (B2C, B2B, ONDC, and E-Book purchases) 2 full days (48h) after delivery.
 *   2) rating: Live average rating across all non-rejected customer reviews,
 *      E-Book reviews, and testimonials — automatically clamped >= 4.0 stars.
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
    $decoded = json_decode((string)@file_get_contents($fp), true);
    return is_array($decoded) ? $decoded : [];
}

function kmComputeStorefrontMetrics($dir, $nowTs = null) {
    $now = $nowTs !== null ? (int)$nowTs : time();
    $twoDaysSeconds = 2 * 24 * 60 * 60;
    $baseline = 200;

    $deliveredExtraUnits = 0;
    $pendingWithinTwoDaysUnits = 0;

    $evaluateOrder = function($isDelivered, $deliveredTimeStr, $qty) use ($now, $twoDaysSeconds, &$deliveredExtraUnits, &$pendingWithinTwoDaysUnits) {
        if (!$isDelivered || $qty <= 0) return;
        $ts = $deliveredTimeStr ? @strtotime((string)$deliveredTimeStr) : false;
        if ($ts === false) return;
        if (($now - $ts) >= $twoDaysSeconds) {
            $deliveredExtraUnits += $qty;
        } else {
            $pendingWithinTwoDaysUnits += $qty;
        }
    };

    // 1. B2C Orders
    foreach (kmReadJsonCollection($dir, 'b2c_orders') as $o) {
        if (!is_array($o)) continue;
        $isDel = (($o['orderStatus'] ?? '') === 'delivered') && (($o['paymentStatus'] ?? '') !== 'failed');
        $qty = 0;
        if (is_array($o['items'] ?? null) && !empty($o['items'])) {
            foreach ($o['items'] as $it) $qty += max(1, (int)($it['quantity'] ?? 1));
        } else {
            $qty = 1;
        }
        $dt = $o['deliveredAt'] ?? $o['updatedAt'] ?? $o['confirmedAt'] ?? $o['createdAt'] ?? '';
        $evaluateOrder($isDel, $dt, $qty);
    }

    // 2. B2B Orders
    foreach (kmReadJsonCollection($dir, 'b2b_orders') as $o) {
        if (!is_array($o)) continue;
        $statusOk = (($o['orderStatus'] ?? '') === 'delivered' || ($o['status'] ?? '') === 'delivered');
        $isDel = $statusOk && (($o['paymentStatus'] ?? '') !== 'failed');
        $qty = 0;
        if (is_array($o['items'] ?? null) && !empty($o['items'])) {
            foreach ($o['items'] as $it) $qty += max(1, (int)($it['quantity'] ?? 1));
        } else {
            $qty = 1;
        }
        $dt = $o['deliveredAt'] ?? $o['updatedAt'] ?? $o['confirmedAt'] ?? $o['createdAt'] ?? '';
        $evaluateOrder($isDel, $dt, $qty);
    }

    // 3. E-Book Digital Orders (instant delivery upon verified payment)
    $ebookOrderItems = kmReadJsonCollection($dir, 'ebook_order_items');
    $ebookQtyByOrder = [];
    foreach ($ebookOrderItems as $it) {
        $oid = (string)($it['orderId'] ?? '');
        if ($oid !== '') $ebookQtyByOrder[$oid] = ($ebookQtyByOrder[$oid] ?? 0) + max(1, (int)($it['quantity'] ?? 1));
    }
    foreach (kmReadJsonCollection($dir, 'ebook_orders') as $o) {
        if (!is_array($o)) continue;
        $isPaid = (($o['paymentStatus'] ?? '') === 'paid') && !in_array(($o['orderStatus'] ?? ''), ['refunded', 'cancelled'], true);
        $oid = (string)($o['id'] ?? '');
        $qty = $ebookQtyByOrder[$oid] ?? max(1, (int)($o['itemCount'] ?? 1));
        $dt = $o['deliveredAt'] ?? $o['paidAt'] ?? $o['updatedAt'] ?? $o['createdAt'] ?? '';
        $evaluateOrder($isPaid, $dt, $qty);
    }

    // 4. ONDC Orders
    $ondcOrders = kmReadJsonCollection($dir, 'ondc_orders');
    foreach ($ondcOrders as $o) {
        if (!is_array($o)) continue;
        $st = strtolower((string)($o['orderStatus'] ?? $o['status'] ?? ''));
        $isDel = ($st === 'delivered' || $st === 'completed');
        $qty = 0;
        $items = $o['payload']['items'] ?? [];
        if (is_array($items) && !empty($items)) {
            foreach ($items as $it) $qty += max(1, (int)($it['quantity']['count'] ?? 1));
        } else {
            $qty = 1;
        }
        $dt = $o['deliveredAt'] ?? $o['updatedAt'] ?? $o['createdAt'] ?? '';
        $evaluateOrder($isDel, $dt, $qty);
    }

    // 5. Dynamic Consumer & B2B Rating (Minimum 4.0 floor enforced)
    $allRatings = [];
    foreach (['reviews', 'ebook_reviews', 'testimonials'] as $revCol) {
        foreach (kmReadJsonCollection($dir, $revCol) as $r) {
            if (!is_array($r)) continue;
            if (($r['status'] ?? '') === 'rejected') continue;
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
        $rating = max(4.0, min(5.0, round($rawAvg, 1)));
    }

    return [
        'success' => true,
        'deliveredUnits' => $baseline + $deliveredExtraUnits,
        'baselineUnits' => $baseline,
        'deliveredPostTwoDaysUnits' => $deliveredExtraUnits,
        'pendingTwoDayUnits' => $pendingWithinTwoDaysUnits,
        'rating' => $rating,
        'ratingFloor' => 4.0,
        'reviewCount' => $reviewCount,
        'timestamp' => gmdate('c', $now),
    ];
}

$dir = kmMetricsStorageDir();
echo json_encode(kmComputeStorefrontMetrics($dir), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
