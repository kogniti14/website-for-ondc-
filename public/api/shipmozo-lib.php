<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Shared Shipmozo Logistics & Tracking Library
 * Base API: https://shipping-api.com/app/api/v1
 * Security: Never embeds or exposes private keys to browser bundles; resolves keys from
 * environment variables, .env files, or HTTP-denied .shipmozo_secrets.json server vault.
 */

if (!defined('SHIPMOZO_API_BASE')) {
    define('SHIPMOZO_API_BASE', 'https://shipping-api.com/app/api/v1');
}

if (!function_exists('kmShipmozoStorageDir')) {
    function kmShipmozoStorageDir() {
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
}

if (!function_exists('kmShipmozoWithLock')) {
    function kmShipmozoWithLock($name, $callback) {
        $dir = kmShipmozoStorageDir();
        $lockDir = $dir . '/.locks';
        if (!file_exists($lockDir)) @mkdir($lockDir, 0775, true);
        $fp = @fopen($lockDir . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $name) . '.lock', 'c+');
        if (!$fp) return $callback();
        @flock($fp, LOCK_EX);
        try {
            return $callback();
        } finally {
            @flock($fp, LOCK_UN);
            @fclose($fp);
        }
    }
}

if (!function_exists('kmShipmozoReadJson')) {
    function kmShipmozoReadJson($name, $isObject = false) {
        $fp = kmShipmozoStorageDir() . '/' . preg_replace('/[^a-zA-Z0-9_-]/', '', $name) . '.json';
        if (!file_exists($fp) || !is_readable($fp)) return [];
        $fh = @fopen($fp, 'rb');
        if (!$fh) return [];
        @flock($fh, LOCK_SH);
        $raw = stream_get_contents($fh);
        @flock($fh, LOCK_UN);
        @fclose($fh);
        $decoded = json_decode((string)$raw, true);
        if (!is_array($decoded)) return [];
        return $decoded;
    }
}

if (!function_exists('kmShipmozoWriteJson')) {
    function kmShipmozoWriteJson($name, $data, $isObject = false) {
        $dir = kmShipmozoStorageDir();
        if (!file_exists($dir)) @mkdir($dir, 0775, true);
        $cleanName = preg_replace('/[^a-zA-Z0-9_-]/', '', $name);
        $fp = $dir . '/' . $cleanName . '.json';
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
    }
}

if (!function_exists('kmShipmozoResolveEnv')) {
    function kmShipmozoResolveEnv($key, &$source = null) {
        $keys = [$key, 'REDIRECT_' . $key, 'REDIRECT_REDIRECT_' . $key, 'VITE_' . $key, strtoupper($key)];
        foreach ($keys as $k) {
            $v = getenv($k);
            if ($v !== false && trim($v) !== '') {
                $source = 'env';
                return trim($v);
            }
            if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') {
                $source = 'env';
                return trim((string)$_ENV[$k]);
            }
            if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') {
                $source = 'env';
                return trim((string)$_SERVER[$k]);
            }
        }

        $docRoot = isset($_SERVER['DOCUMENT_ROOT']) ? rtrim($_SERVER['DOCUMENT_ROOT'], '/') : '';
        $userHome = !empty($_SERVER['HOME']) ? rtrim($_SERVER['HOME'], '/') : '';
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
            $userHome ? $userHome . '/domains/kognitiminds.com/public_html' : null,
        ]));
        $fileNames = ['.env', '.env.production', '.env.local', 'data/.env', 'data/storage/.env', 'public/.env'];
        foreach ($baseDirs as $d) {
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
                            if (($vn === $key || $vn === 'VITE_' . $key) && $vv !== '') {
                                $source = 'dotenv_file';
                                return $vv;
                            }
                        }
                    }
                }
            }
        }

        // Protected server vault file (.htaccess blocked)
        $vaultCandidates = array_unique(array_filter([
            kmShipmozoStorageDir() . '/.shipmozo_secrets.json',
            dirname(__DIR__, 2) . '/data/storage/.shipmozo_secrets.json',
            dirname(__DIR__) . '/data/storage/.shipmozo_secrets.json',
            __DIR__ . '/../../data/storage/.shipmozo_secrets.json',
            sys_get_temp_dir() . '/kogniti_storage/.shipmozo_secrets.json',
        ]));
        foreach ($vaultCandidates as $vf) {
            if (file_exists($vf) && is_readable($vf)) {
                $vault = json_decode((string)@file_get_contents($vf), true);
                if (is_array($vault) && !empty($vault[$key]) && is_string($vault[$key])) {
                    $source = 'server_vault';
                    return trim($vault[$key]);
                }
            }
        }

        $source = 'missing';
        return '';
    }
}

if (!function_exists('kmShipmozoMaskKey')) {
    function kmShipmozoMaskKey($key) {
        $k = trim((string)$key);
        if ($k === '') return '';
        if (strlen($k) <= 8) return str_repeat('•', strlen($k));
        return substr($k, 0, 4) . str_repeat('•', max(4, strlen($k) - 8)) . substr($k, -4);
    }
}

if (!function_exists('kmShipmozoGetSettings')) {
    function kmShipmozoGetSettings() {
        $defaults = [
            'enabled' => true,
            'autoPushOnConfirm' => true,
            'autoAssignCourierOnShip' => true,
            'warehouseId' => 80432,
            'warehouseLabel' => 'Kogniti Minds Private Limited (Greater Noida West - 201306)',
            'pickupPincode' => '201306',
            'defaultWeightGrams' => 1000,
            'defaultLengthCm' => 30,
            'defaultWidthCm' => 22,
            'defaultHeightCm' => 6,
            'typeOfPackage' => 'SPS',
            'preferredCourierId' => '',
            'updatedAt' => gmdate('c'),
        ];
        $saved = kmShipmozoReadJson('shipmozo_settings', true);
        if (!is_array($saved) || empty($saved)) return $defaults;
        return array_merge($defaults, $saved);
    }
}

if (!function_exists('kmShipmozoSaveSettings')) {
    function kmShipmozoSaveSettings($input) {
        $current = kmShipmozoGetSettings();
        $updated = [
            'enabled' => isset($input['enabled']) ? (bool)$input['enabled'] : $current['enabled'],
            'autoPushOnConfirm' => isset($input['autoPushOnConfirm']) ? (bool)$input['autoPushOnConfirm'] : $current['autoPushOnConfirm'],
            'autoAssignCourierOnShip' => isset($input['autoAssignCourierOnShip']) ? (bool)$input['autoAssignCourierOnShip'] : $current['autoAssignCourierOnShip'],
            'warehouseId' => isset($input['warehouseId']) ? (int)$input['warehouseId'] : (int)$current['warehouseId'],
            'warehouseLabel' => isset($input['warehouseLabel']) ? trim((string)$input['warehouseLabel']) : $current['warehouseLabel'],
            'pickupPincode' => isset($input['pickupPincode']) ? preg_replace('/\D/', '', (string)$input['pickupPincode']) : $current['pickupPincode'],
            'defaultWeightGrams' => max(100, (int)($input['defaultWeightGrams'] ?? $current['defaultWeightGrams'])),
            'defaultLengthCm' => max(1, (int)($input['defaultLengthCm'] ?? $current['defaultLengthCm'])),
            'defaultWidthCm' => max(1, (int)($input['defaultWidthCm'] ?? $current['defaultWidthCm'])),
            'defaultHeightCm' => max(1, (int)($input['defaultHeightCm'] ?? $current['defaultHeightCm'])),
            'typeOfPackage' => in_array(($input['typeOfPackage'] ?? $current['typeOfPackage']), ['SPS', 'MPS'], true) ? ($input['typeOfPackage'] ?? $current['typeOfPackage']) : 'SPS',
            'preferredCourierId' => isset($input['preferredCourierId']) ? trim((string)$input['preferredCourierId']) : $current['preferredCourierId'],
            'updatedAt' => gmdate('c'),
        ];
        kmShipmozoWithLock('shipmozo_settings', function() use ($updated) {
            kmShipmozoWriteJson('shipmozo_settings', $updated, true);
        });
        return $updated;
    }
}

if (!function_exists('kmShipmozoSaveSecrets')) {
    function kmShipmozoSaveSecrets($publicKey, $privateKey) {
        $dir = kmShipmozoStorageDir();
        if (!file_exists($dir)) @mkdir($dir, 0775, true);
        @file_put_contents(dirname($dir) . '/.htaccess', "Order Allow,Deny\nDeny from all\n");
        @file_put_contents($dir . '/.htaccess', "Order Allow,Deny\nDeny from all\n");

        $vaultFile = $dir . '/.shipmozo_secrets.json';
        $existing = file_exists($vaultFile) ? (json_decode((string)@file_get_contents($vaultFile), true) ?: []) : [];
        $updated = array_merge($existing, [
            'SHIPMOZO_PUBLIC_KEY' => trim((string)$publicKey),
            'SHIPMOZO_PRIVATE_KEY' => trim((string)$privateKey),
            'UPDATED_AT' => gmdate('c'),
        ]);
        $encoded = json_encode($updated, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
        $tmp = $vaultFile . '.tmp.' . uniqid('', true);
        if (@file_put_contents($tmp, $encoded, LOCK_EX) === false || !@rename($tmp, $vaultFile)) {
            @unlink($tmp);
            @file_put_contents($vaultFile, $encoded, LOCK_EX);
        }
        @chmod($vaultFile, 0600);
        return true;
    }
}

if (!function_exists('kmShipmozoApiRequest')) {
    function kmShipmozoApiRequest($method, $endpointPath, $payload = null, $overrideCreds = null) {
        $pubKey = trim((string)($overrideCreds['publicKey'] ?? kmShipmozoResolveEnv('SHIPMOZO_PUBLIC_KEY')));
        $privKey = trim((string)($overrideCreds['privateKey'] ?? kmShipmozoResolveEnv('SHIPMOZO_PRIVATE_KEY')));
        if ($pubKey === '' || $privKey === '') {
            return [
                'ok' => false,
                'httpCode' => 503,
                'error' => 'Shipmozo API keys are not configured on the server.',
                'data' => null,
            ];
        }

        if (!function_exists('curl_init')) {
            return [
                'ok' => false,
                'httpCode' => 500,
                'error' => 'PHP cURL extension is unavailable.',
                'data' => null,
            ];
        }

        $url = rtrim(SHIPMOZO_API_BASE, '/') . '/' . ltrim($endpointPath, '/');
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 18);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 8);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Accept: application/json',
            'Content-Type: application/json',
            'public-key: ' . $pubKey,
            'private-key: ' . $privKey,
        ]);

        $upperMethod = strtoupper($method);
        if ($upperMethod === 'POST') {
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload ?? new stdClass(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        }

        $resp = curl_exec($ch);
        $curlErr = curl_error($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($resp === false || $curlErr) {
            return [
                'ok' => false,
                'httpCode' => 502,
                'error' => 'Shipmozo network error: ' . ($curlErr ?: 'empty response'),
                'data' => null,
            ];
        }

        $decoded = json_decode($resp, true);
        if (!is_array($decoded)) {
            return [
                'ok' => false,
                'httpCode' => $httpCode ?: 502,
                'error' => 'Invalid JSON response from Shipmozo API.',
                'raw' => substr($resp, 0, 300),
                'data' => null,
            ];
        }

        $resultFlag = (string)($decoded['result'] ?? '0');
        $errDetail = '';
        if (isset($decoded['data']['error']) && is_string($decoded['data']['error']) && $decoded['data']['error'] !== '') {
            $errDetail = $decoded['data']['error'];
        } elseif (!empty($decoded['message']) && $resultFlag !== '1') {
            $errDetail = (string)$decoded['message'];
        }

        return [
            'ok' => ($httpCode >= 200 && $httpCode < 300 && $resultFlag === '1'),
            'httpCode' => $httpCode,
            'result' => $resultFlag,
            'message' => (string)($decoded['message'] ?? ''),
            'error' => $errDetail,
            'data' => $decoded['data'] ?? null,
            'rawDecoded' => $decoded,
        ];
    }
}

if (!function_exists('kmShipmozoGetWarehouses')) {
    function kmShipmozoGetWarehouses($overrideCreds = null) {
        return kmShipmozoApiRequest('GET', 'get-warehouses', null, $overrideCreds);
    }
}

if (!function_exists('kmShipmozoSanitizePhone')) {
    function kmShipmozoSanitizePhone($rawPhone) {
        $digits = preg_replace('/\D/', '', (string)$rawPhone);
        if (strlen($digits) >= 10) {
            return substr($digits, -10);
        }
        return '9999999999';
    }
}

if (!function_exists('kmShipmozoSanitizePincode')) {
    function kmShipmozoSanitizePincode($rawPin, $fallback = '201306') {
        $digits = preg_replace('/\D/', '', (string)$rawPin);
        return (strlen($digits) === 6) ? $digits : $fallback;
    }
}

if (!function_exists('kmShipmozoComputeOrderWeightAndValue')) {
    function kmShipmozoComputeOrderMetrics($order, $settings) {
        $items = is_array($order['items'] ?? null) ? $order['items'] : [];
        $productsDb = kmShipmozoReadJson('products', false);
        $weightById = [];
        foreach ($productsDb as $p) {
            if (!is_array($p) || empty($p['id'])) continue;
            $wStr = strtolower((string)($p['weight'] ?? ''));
            if (preg_match('/([\d.]+)\s*kg/', $wStr, $m)) {
                $weightById[$p['id']] = (int)round(((float)$m[1]) * 1000);
            } elseif (preg_match('/([\d.]+)\s*g/', $wStr, $m)) {
                $weightById[$p['id']] = (int)round((float)$m[1]);
            }
        }

        $totalWeight = 0;
        $productDetail = [];
        $subTotal = 0;
        $fallbackUnitWeight = max(250, (int)($settings['defaultWeightGrams'] ?? 1000));

        foreach ($items as $it) {
            if (!is_array($it)) continue;
            $qty = max(1, (int)($it['quantity'] ?? ($it['units'] ?? 1)));
            $pid = (string)($it['productId'] ?? ($it['id'] ?? ''));
            $unitW = $weightById[$pid] ?? $fallbackUnitWeight;
            $totalWeight += $unitW * $qty;

            $unitPrice = (float)($it['effectiveUnitPrice'] ?? $it['unitPrice'] ?? $it['price'] ?? $it['wholesalePrice'] ?? 0);
            if ($unitPrice <= 0 && !empty($it['total'])) {
                $unitPrice = round(((float)$it['total']) / $qty, 2);
            }
            $subTotal += $unitPrice * $qty;

            $productDetail[] = [
                'name' => trim((string)($it['productName'] ?? $it['name'] ?? 'Kogniti Minds Product')),
                'sku_number' => trim((string)($it['sku'] ?? $it['sku_number'] ?? ($pid ?: 'KM-SKU-01'))),
                'quantity' => $qty,
                'unit_price' => max(1, round($unitPrice, 2)),
                'hsn' => trim((string)($it['hsn'] ?? '48025610')),
                'product_category' => 'Sustainable Paper & Stationery',
            ];
        }

        if (empty($productDetail)) {
            $fallbackAmount = max(1, round((float)($order['total'] ?? $order['grandTotal'] ?? 289), 2));
            $productDetail[] = [
                'name' => 'Kogniti Minds Paper Order',
                'sku_number' => 'KM-GEN-01',
                'quantity' => 1,
                'unit_price' => $fallbackAmount,
                'hsn' => '48025610',
                'product_category' => 'Sustainable Paper & Stationery',
            ];
            $totalWeight = $fallbackUnitWeight;
        }

        return [
            'weightGrams' => max(500, $totalWeight),
            'productDetail' => $productDetail,
            'orderAmount' => max(1, round((float)($order['total'] ?? $order['grandTotal'] ?? $subTotal), 2)),
        ];
    }
}

if (!function_exists('kmShipmozoRateCalculator')) {
    function kmShipmozoRateCalculator($params) {
        $settings = kmShipmozoGetSettings();
        $pickupPin = (int)kmShipmozoSanitizePincode($params['pickupPincode'] ?? ($settings['pickupPincode'] ?? '201306'), '201306');
        $deliveryPin = (int)kmShipmozoSanitizePincode($params['deliveryPincode'] ?? '110001', '110001');
        $weightGrams = max(100, (int)($params['weightGrams'] ?? 1000));
        $orderAmount = max(1, (float)($params['orderAmount'] ?? 289));
        $payType = strtoupper(trim((string)($params['paymentType'] ?? 'PREPAID'))) === 'COD' ? 'COD' : 'PREPAID';
        $len = max(1, (string)($params['lengthCm'] ?? ($settings['defaultLengthCm'] ?? 30)));
        $wid = max(1, (string)($params['widthCm'] ?? ($settings['defaultWidthCm'] ?? 22)));
        $hei = max(1, (string)($params['heightCm'] ?? ($settings['defaultHeightCm'] ?? 6)));

        $payload = [
            'pickup_pincode' => $pickupPin,
            'delivery_pincode' => $deliveryPin,
            'payment_type' => $payType,
            'shipment_type' => 'FORWARD',
            'order_amount' => $orderAmount,
            'type_of_package' => ($settings['typeOfPackage'] ?? 'SPS'),
            'rov_type' => 'ROV_OWNER',
            'weight' => $weightGrams,
            'dimensions' => [
                [
                    'no_of_box' => '1',
                    'length' => $len,
                    'width' => $wid,
                    'height' => $hei,
                ],
            ],
        ];
        return kmShipmozoApiRequest('POST', 'rate-calculator', $payload);
    }
}

if (!function_exists('kmShipmozoSyncBackToOrderCollections')) {
    function kmShipmozoSyncBackToOrderCollections($orderId, $orderNumber, $orderType, $patch) {
        $cols = [];
        if ($orderType === 'b2c') $cols = ['b2c_orders', 'b2b_orders'];
        elseif ($orderType === 'b2b') $cols = ['b2b_orders', 'b2c_orders'];
        elseif ($orderType === 'ondc') $cols = ['ondc_orders'];
        else $cols = ['b2c_orders', 'b2b_orders', 'ondc_orders'];

        foreach ($cols as $col) {
            kmShipmozoWithLock($col, function() use ($col, $orderId, $orderNumber, $patch) {
                $fp = kmShipmozoStorageDir() . '/' . $col . '.json';
                if (!file_exists($fp)) return;
                $list = json_decode((string)@file_get_contents($fp), true);
                if (!is_array($list)) return;

                $changed = false;
                if ($col === 'ondc_orders') {
                    foreach ($list as $k => $ord) {
                        if (!is_array($ord)) continue;
                        if (($ord['id'] ?? '') === $orderId || ($ord['id'] ?? '') === $orderNumber || $k === $orderId || $k === $orderNumber) {
                            $list[$k] = array_merge($ord, $patch, ['updatedAt' => gmdate('c')]);
                            $changed = true;
                            break;
                        }
                    }
                    if ($changed) {
                        file_put_contents($fp, json_encode($list, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
                    }
                } else {
                    foreach ($list as $idx => $ord) {
                        if (!is_array($ord)) continue;
                        $matches = ($orderId && ($ord['id'] ?? '') === $orderId) ||
                            ($orderNumber && (($ord['orderNumber'] ?? '') === $orderNumber || ($ord['id'] ?? '') === $orderNumber));
                        if ($matches) {
                            $list[$idx] = array_merge($ord, $patch, ['updatedAt' => gmdate('c')]);
                            $changed = true;
                            break;
                        }
                    }
                    if ($changed) {
                        kmShipmozoWriteJson($col, $list, false);
                    }
                }
            });
        }
    }
}

if (!function_exists('kmShipmozoPushOrder')) {
    function kmShipmozoPushOrder($orderInput) {
        $settings = kmShipmozoGetSettings();
        if (empty($settings['enabled'])) {
            return ['success' => false, 'skipped' => true, 'message' => 'Shipmozo integration is disabled in Admin Settings.'];
        }

        $orderType = strtolower(trim((string)($orderInput['orderType'] ?? 'b2c')));
        if ($orderType === 'ebook' || $orderType === 'ebooks' || !empty($orderInput['isDigital'])) {
            return ['success' => false, 'skipped' => true, 'message' => 'Digital E-Books do not require physical shipping.'];
        }

        $orderId = trim((string)($orderInput['id'] ?? $orderInput['orderId'] ?? ''));
        $orderNumber = trim((string)($orderInput['orderNumber'] ?? $orderId));
        if ($orderNumber === '') {
            return ['success' => false, 'error' => 'Order ID or Order Number is required.'];
        }

        $assignCourierRequested = !empty($orderInput['assignCourier']);
        $requestedCourierId = trim((string)($orderInput['courierId'] ?? ($settings['preferredCourierId'] ?? '')));

        // 1. Atomic check inside lock to prevent duplicate order push to Shipmozo
        $existingRecord = kmShipmozoWithLock('shipmozo_orders', function() use ($orderId, $orderNumber) {
            $ledger = kmShipmozoReadJson('shipmozo_orders', false);
            foreach ($ledger as $rec) {
                if (!is_array($rec)) continue;
                if (strtolower((string)($rec['shipmozoStatus'] ?? '')) === 'cancelled') continue;
                if (($orderId !== '' && ($rec['orderId'] ?? '') === $orderId) ||
                    ($orderNumber !== '' && ($rec['orderNumber'] ?? '') === $orderNumber)) {
                    return $rec;
                }
            }
            return null;
        });

        if ($existingRecord && !empty($existingRecord['shipmozoOrderId'])) {
            if ($assignCourierRequested && empty($existingRecord['awbNumber'])) {
                return kmShipmozoAssignCourier($existingRecord['shipmozoOrderId'], $requestedCourierId, $orderInput);
            }
            return [
                'success' => true,
                'alreadyPushed' => true,
                'shipment' => $existingRecord,
            ];
        }

        // 2. Build validated Shipmozo push-order payload
        $shipping = is_array($orderInput['shippingAddress'] ?? null) ? $orderInput['shippingAddress'] : [];
        $billing = is_array($orderInput['billingAddress'] ?? null) ? $orderInput['billingAddress'] : $shipping;

        $consigneeName = trim((string)($shipping['fullName'] ?? $orderInput['customerName'] ?? $orderInput['businessName'] ?? 'Kogniti Customer'));
        if ($consigneeName === '') $consigneeName = 'Kogniti Customer';

        $consigneePhone = kmShipmozoSanitizePhone($shipping['phone'] ?? $orderInput['customerPhone'] ?? ($billing['phone'] ?? ''));
        $consigneeEmail = trim((string)($shipping['email'] ?? $orderInput['customerEmail'] ?? 'support@kognitiminds.com'));
        if (!filter_var($consigneeEmail, FILTER_VALIDATE_EMAIL)) {
            $consigneeEmail = 'support@kognitiminds.com';
        }

        $addr1 = trim((string)($shipping['street'] ?? $shipping['addressLine1'] ?? $orderInput['address'] ?? 'Customer Delivery Address'));
        if ($addr1 === '') $addr1 = 'Customer Delivery Address';
        $addr2 = trim((string)($shipping['landmark'] ?? $shipping['addressLine2'] ?? ''));
        $pincode = kmShipmozoSanitizePincode($shipping['pincode'] ?? $orderInput['deliveryPincode'] ?? '201306');
        $city = trim((string)($shipping['city'] ?? 'New Delhi')) ?: 'New Delhi';
        $state = trim((string)($shipping['state'] ?? 'Delhi')) ?: 'Delhi';

        $metrics = kmShipmozoComputeOrderMetrics($orderInput, $settings);
        $paymentMethod = strtolower(trim((string)($orderInput['paymentMethod'] ?? $orderInput['paymentMode'] ?? 'razorpay')));
        $paymentStatus = strtolower(trim((string)($orderInput['paymentStatus'] ?? 'paid')));
        $paymentType = ($paymentMethod === 'cod' && $paymentStatus !== 'paid') ? 'COD' : 'PREPAID';

        $warehouseId = (int)($orderInput['warehouseId'] ?? $settings['warehouseId'] ?? 80432);
        $orderDate = date('Y-m-d');
        if (!empty($orderInput['createdAt']) && ($ts = @strtotime((string)$orderInput['createdAt'])) !== false) {
            $orderDate = date('Y-m-d', $ts);
        }

        $payload = [
            'order_id' => $orderNumber,
            'order_date' => $orderDate,
            'order_type' => 'NON_ESSENTIALS',
            'consignee_name' => $consigneeName,
            'consignee_phone' => $consigneePhone,
            'consignee_email' => $consigneeEmail,
            'consignee_address_line_one' => $addr1,
            'consignee_address_line_two' => $addr2,
            'consignee_pin_code' => $pincode,
            'consignee_city' => $city,
            'consignee_state' => $state,
            'product_detail' => $metrics['productDetail'],
            'payment_type' => $paymentType,
            'cod_amount' => ($paymentType === 'COD') ? $metrics['orderAmount'] : 0,
            'weight' => $metrics['weightGrams'],
            'length' => max(1, (int)($settings['defaultLengthCm'] ?? 30)),
            'width' => max(1, (int)($settings['defaultWidthCm'] ?? 22)),
            'height' => max(1, (int)($settings['defaultHeightCm'] ?? 6)),
            'warehouse_id' => $warehouseId,
            'gst_ewaybill_number' => '',
            'gstin_number' => trim((string)($orderInput['gstin'] ?? $orderInput['optionalGstin'] ?? '')),
            'type_of_package' => (string)($settings['typeOfPackage'] ?? 'SPS'),
        ];

        $apiRes = kmShipmozoApiRequest('POST', 'push-order', $payload);
        if (!$apiRes['ok'] || empty($apiRes['data']['order_id'])) {
            // Log failed push attempt so Admin can inspect & retry
            $errMsg = $apiRes['error'] ?: ($apiRes['message'] ?: 'Shipmozo rejected push-order request');
            kmShipmozoWithLock('shipmozo_orders', function() use ($orderId, $orderNumber, $orderType, $warehouseId, $errMsg, $pincode, $consigneeName) {
                $ledger = kmShipmozoReadJson('shipmozo_orders', false);
                $ledger = array_values(array_filter($ledger, function($r) use ($orderNumber) {
                    return ($r['orderNumber'] ?? '') !== $orderNumber;
                }));
                array_unshift($ledger, [
                    'orderId' => $orderId ?: $orderNumber,
                    'orderNumber' => $orderNumber,
                    'orderType' => $orderType,
                    'consigneeName' => $consigneeName,
                    'deliveryPincode' => $pincode,
                    'warehouseId' => $warehouseId,
                    'shipmozoOrderId' => '',
                    'awbNumber' => '',
                    'courierPartner' => '',
                    'shipmozoStatus' => 'SYNC_ERROR',
                    'lastError' => $errMsg,
                    'updatedAt' => gmdate('c'),
                ]);
                kmShipmozoWriteJson('shipmozo_orders', array_slice($ledger, 0, 1000), false);
            });
            return [
                'success' => false,
                'error' => $errMsg,
                'details' => $apiRes,
            ];
        }

        $smzOrderId = (string)$apiRes['data']['order_id'];
        $shipmentRecord = [
            'orderId' => $orderId ?: $orderNumber,
            'orderNumber' => $orderNumber,
            'orderType' => $orderType,
            'consigneeName' => $consigneeName,
            'deliveryPincode' => $pincode,
            'city' => $city,
            'state' => $state,
            'paymentType' => $paymentType,
            'orderAmount' => $metrics['orderAmount'],
            'weightGrams' => $metrics['weightGrams'],
            'warehouseId' => $warehouseId,
            'shipmozoOrderId' => $smzOrderId,
            'awbNumber' => '',
            'courierPartner' => 'Shipmozo Fulfillment',
            'shipmozoStatus' => 'NEW_ORDER',
            'lastError' => '',
            'pushedAt' => gmdate('c'),
            'updatedAt' => gmdate('c'),
        ];

        kmShipmozoWithLock('shipmozo_orders', function() use ($shipmentRecord, $orderNumber) {
            $ledger = kmShipmozoReadJson('shipmozo_orders', false);
            $ledger = array_values(array_filter($ledger, function($r) use ($orderNumber) {
                return ($r['orderNumber'] ?? '') !== $orderNumber;
            }));
            array_unshift($ledger, $shipmentRecord);
            kmShipmozoWriteJson('shipmozo_orders', array_slice($ledger, 0, 1000), false);
        });

        kmShipmozoSyncBackToOrderCollections($orderId, $orderNumber, $orderType, [
            'shipmozoOrderId' => $smzOrderId,
            'shipmozoStatus' => 'NEW_ORDER',
            'shipmozoWarehouseId' => $warehouseId,
            'courierPartner' => 'Shipmozo Fulfillment',
            'trackingNumber' => $smzOrderId,
        ]);

        if ($assignCourierRequested) {
            return kmShipmozoAssignCourier($smzOrderId, $requestedCourierId, $orderInput);
        }

        return [
            'success' => true,
            'alreadyPushed' => false,
            'shipment' => $shipmentRecord,
        ];
    }
}

if (!function_exists('kmShipmozoAssignCourier')) {
    function kmShipmozoAssignCourier($orderRef, $courierId = '', $orderInput = null) {
        $orderRef = trim((string)$orderRef);
        $settings = kmShipmozoGetSettings();

        $ledger = kmShipmozoReadJson('shipmozo_orders', false);
        $recordIdx = null;
        $record = null;
        foreach ($ledger as $idx => $rec) {
            if (!is_array($rec)) continue;
            if (($rec['shipmozoOrderId'] ?? '') === $orderRef || ($rec['orderId'] ?? '') === $orderRef || ($rec['orderNumber'] ?? '') === $orderRef) {
                $recordIdx = $idx;
                $record = $rec;
                break;
            }
        }

        if (!$record && is_array($orderInput)) {
            $pushRes = kmShipmozoPushOrder($orderInput);
            if (empty($pushRes['success']) || empty($pushRes['shipment']['shipmozoOrderId'])) {
                return $pushRes;
            }
            $record = $pushRes['shipment'];
            $ledger = kmShipmozoReadJson('shipmozo_orders', false);
            foreach ($ledger as $idx => $rec) {
                if (($rec['shipmozoOrderId'] ?? '') === $record['shipmozoOrderId']) {
                    $recordIdx = $idx;
                    break;
                }
            }
        }

        if (!$record || empty($record['shipmozoOrderId'])) {
            return ['success' => false, 'error' => 'Order has not been pushed to Shipmozo yet. Push order first.'];
        }

        $smzOrderId = (string)$record['shipmozoOrderId'];
        $selectedCourierId = trim((string)$courierId);
        $selectedCourierName = '';

        // Auto-select lowest/best serviceable courier via live Shipmozo Rate Calculator if courierId not provided
        if ($selectedCourierId === '') {
            $ratesRes = kmShipmozoRateCalculator([
                'pickupPincode' => $settings['pickupPincode'] ?? '201306',
                'deliveryPincode' => $record['deliveryPincode'] ?? '110001',
                'paymentType' => $record['paymentType'] ?? 'PREPAID',
                'weightGrams' => $record['weightGrams'] ?? 1000,
                'orderAmount' => $record['orderAmount'] ?? 289,
            ]);
            if ($ratesRes['ok'] && is_array($ratesRes['data']) && !empty($ratesRes['data'])) {
                $sorted = $ratesRes['data'];
                usort($sorted, function($a, $b) {
                    return ((float)($a['total_charges'] ?? 999999)) <=> ((float)($b['total_charges'] ?? 999999));
                });
                $selectedCourierId = (string)($sorted[0]['id'] ?? '');
                $selectedCourierName = (string)($sorted[0]['name'] ?? '');
            }
        }

        if ($selectedCourierId === '') {
            return ['success' => false, 'error' => 'No serviceable Shipmozo courier returned for pincode ' . ($record['deliveryPincode'] ?? '')];
        }

        $assignRes = kmShipmozoApiRequest('POST', 'assign-courier', [
            'order_id' => $smzOrderId,
            'courier_id' => $selectedCourierId,
        ]);

        if (!$assignRes['ok']) {
            return [
                'success' => false,
                'error' => $assignRes['error'] ?: ($assignRes['message'] ?: 'Shipmozo courier assignment failed'),
                'details' => $assignRes,
            ];
        }

        $awb = (string)($assignRes['data']['awb_number'] ?? $assignRes['data']['awb'] ?? $record['awbNumber'] ?? '');
        $courierName = (string)($assignRes['data']['courier_name'] ?? $selectedCourierName ?: 'Shipmozo Courier #' . $selectedCourierId);
        $newStatus = $awb !== '' ? 'COURIER_ASSIGNED' : 'COURIER_SELECTED';

        // Refresh order detail to grab AWB immediately if populated asynchronously
        if ($awb === '') {
            $detail = kmShipmozoApiRequest('GET', 'get-order-detail/' . urlencode($smzOrderId));
            if ($detail['ok'] && is_array($detail['data'][0] ?? null)) {
                $d0 = $detail['data'][0];
                $awb = (string)($d0['shipping_details']['awb_number'] ?? $d0['shipping_details'][0]['awb_number'] ?? '');
                if (!empty($d0['shipping_details']['courier_company'])) {
                    $courierName = (string)$d0['shipping_details']['courier_company'];
                }
            }
        }

        $updatedRecord = array_merge($record, [
            'courierId' => $selectedCourierId,
            'courierPartner' => $courierName,
            'awbNumber' => $awb,
            'shipmozoStatus' => $newStatus,
            'lastError' => '',
            'updatedAt' => gmdate('c'),
        ]);

        kmShipmozoWithLock('shipmozo_orders', function() use ($updatedRecord, $smzOrderId) {
            $ledger = kmShipmozoReadJson('shipmozo_orders', false);
            $replaced = false;
            foreach ($ledger as $idx => $rec) {
                if (($rec['shipmozoOrderId'] ?? '') === $smzOrderId) {
                    $ledger[$idx] = $updatedRecord;
                    $replaced = true;
                    break;
                }
            }
            if (!$replaced) array_unshift($ledger, $updatedRecord);
            kmShipmozoWriteJson('shipmozo_orders', $ledger, false);
        });

        kmShipmozoSyncBackToOrderCollections(
            $record['orderId'] ?? '',
            $record['orderNumber'] ?? '',
            $record['orderType'] ?? 'b2c',
            [
                'shipmozoOrderId' => $smzOrderId,
                'shipmozoAwb' => $awb,
                'shipmozoStatus' => $newStatus,
                'courierPartner' => $courierName,
                'trackingNumber' => $awb !== '' ? $awb : $smzOrderId,
            ]
        );

        return [
            'success' => true,
            'shipment' => $updatedRecord,
            'assignResponse' => $assignRes['data'],
        ];
    }
}

if (!function_exists('kmShipmozoTrackOrder')) {
    function kmShipmozoTrackOrder($orderRef = '', $awbParam = '') {
        $orderRef = trim((string)$orderRef);
        $awbParam = trim((string)$awbParam);

        $ledger = kmShipmozoReadJson('shipmozo_orders', false);
        $matchedShip = null;
        foreach ($ledger as $rec) {
            if (!is_array($rec)) continue;
            if (
                ($orderRef !== '' && (($rec['orderNumber'] ?? '') === $orderRef || ($rec['orderId'] ?? '') === $orderRef || ($rec['shipmozoOrderId'] ?? '') === $orderRef)) ||
                ($awbParam !== '' && ($rec['awbNumber'] ?? '') === $awbParam)
            ) {
                $matchedShip = $rec;
                break;
            }
        }

        // Also check B2C / B2B / ONDC order stores in case order was recorded there
        $orderRecord = null;
        $foundCol = '';
        if ($orderRef !== '') {
            foreach (['b2c_orders', 'b2b_orders', 'ondc_orders'] as $col) {
                $colData = kmShipmozoReadJson($col, false);
                foreach ($colData as $k => $ord) {
                    if (!is_array($ord)) continue;
                    if (($ord['orderNumber'] ?? '') === $orderRef || ($ord['id'] ?? '') === $orderRef || (string)$k === $orderRef || ($ord['shipmozoOrderId'] ?? '') === $orderRef) {
                        $orderRecord = $ord;
                        $foundCol = $col;
                        break 2;
                    }
                }
            }
        }

        $smzOrderId = trim((string)($matchedShip['shipmozoOrderId'] ?? $orderRecord['shipmozoOrderId'] ?? ''));
        $awbNumber = $awbParam !== '' ? $awbParam : trim((string)($matchedShip['awbNumber'] ?? $orderRecord['shipmozoAwb'] ?? ''));
        $courierPartner = trim((string)($matchedShip['courierPartner'] ?? $orderRecord['courierPartner'] ?? 'Shipmozo Fulfillment'));
        $currentStatus = trim((string)($matchedShip['shipmozoStatus'] ?? $orderRecord['shipmozoStatus'] ?? ($orderRecord['orderStatus'] ?? '')));
        $expectedDelivery = '';
        $scans = [];
        $orderDetailData = null;

        if ($smzOrderId !== '') {
            $detailRes = kmShipmozoApiRequest('GET', 'get-order-detail/' . urlencode($smzOrderId));
            if ($detailRes['ok'] && is_array($detailRes['data'][0] ?? null)) {
                $d0 = $detailRes['data'][0];
                $orderDetailData = $d0;
                $currentStatus = (string)($d0['order_status'] ?? $currentStatus);
                if (is_array($d0['shipping_details'] ?? null)) {
                    $sd = isset($d0['shipping_details'][0]) && is_array($d0['shipping_details'][0])
                        ? $d0['shipping_details'][0]
                        : $d0['shipping_details'];
                    if (!empty($sd['awb_number'])) $awbNumber = (string)$sd['awb_number'];
                    if (!empty($sd['courier_company'])) $courierPartner = (string)$sd['courier_company'];
                    elseif (!empty($sd['courier_name'])) $courierPartner = (string)$sd['courier_name'];
                }
            }
        }

        $trackRes = null;
        if ($awbNumber !== '' && strpos($awbNumber, 'DEL-') !== 0 && strpos($awbNumber, 'BLUEDART-') !== 0) {
            $trackRes = kmShipmozoApiRequest('GET', 'track-order?awb_number=' . urlencode($awbNumber));
            if ($trackRes['ok'] && is_array($trackRes['data'] ?? null)) {
                $td = $trackRes['data'];
                if (!empty($td['current_status'])) $currentStatus = (string)$td['current_status'];
                if (!empty($td['courier'])) $courierPartner = (string)$td['courier'];
                if (!empty($td['expected_delivery_date'])) $expectedDelivery = (string)$td['expected_delivery_date'];
                $rawScans = $td['scan_detail'] ?? $td['scans'] ?? $td['tracking_history'] ?? [];
                if (is_array($rawScans)) {
                    foreach ($rawScans as $sc) {
                        if (!is_array($sc)) continue;
                        $scans[] = [
                            'date' => (string)($sc['date'] ?? $sc['time'] ?? $sc['scan_date_time'] ?? ''),
                            'location' => (string)($sc['location'] ?? $sc['scan_location'] ?? ''),
                            'status' => (string)($sc['status'] ?? $sc['scan_status'] ?? ''),
                            'activity' => (string)($sc['activity'] ?? $sc['instructions'] ?? $sc['status'] ?? ''),
                        ];
                    }
                }
            }
        }

        // Sync fresh status & AWB back into local stores if changed
        if ($matchedShip && ($awbNumber !== ($matchedShip['awbNumber'] ?? '') || $currentStatus !== ($matchedShip['shipmozoStatus'] ?? ''))) {
            $updatedPatch = [
                'awbNumber' => $awbNumber,
                'courierPartner' => $courierPartner,
                'shipmozoStatus' => $currentStatus,
                'updatedAt' => gmdate('c'),
            ];
            kmShipmozoWithLock('shipmozo_orders', function() use ($matchedShip, $updatedPatch) {
                $all = kmShipmozoReadJson('shipmozo_orders', false);
                foreach ($all as $i => $r) {
                    if (($r['orderNumber'] ?? '') === ($matchedShip['orderNumber'] ?? '')) {
                        $all[$i] = array_merge($r, $updatedPatch);
                        break;
                    }
                }
                kmShipmozoWriteJson('shipmozo_orders', $all, false);
            });

            $orderPatch = [
                'shipmozoOrderId' => $smzOrderId,
                'shipmozoAwb' => $awbNumber,
                'shipmozoStatus' => $currentStatus,
                'courierPartner' => $courierPartner,
                'trackingNumber' => $awbNumber !== '' ? $awbNumber : $smzOrderId,
                'shipmozoLastTrackedAt' => gmdate('c'),
            ];
            $upperSt = strtoupper($currentStatus);
            if ($upperSt === 'DELIVERED') {
                $orderPatch['orderStatus'] = 'delivered';
                $orderPatch['deliveredAt'] = gmdate('c');
            } elseif (in_array($upperSt, ['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'SHIPPED', 'DISPATCHED'], true)) {
                $orderPatch['orderStatus'] = 'shipped';
            }
            kmShipmozoSyncBackToOrderCollections(
                $matchedShip['orderId'] ?? '',
                $matchedShip['orderNumber'] ?? '',
                $matchedShip['orderType'] ?? ($foundCol === 'b2b_orders' ? 'b2b' : 'b2c'),
                $orderPatch
            );
        }

        return [
            'success' => ($smzOrderId !== '' || $awbNumber !== '' || !empty($scans)),
            'orderId' => $orderRef,
            'shipmozoOrderId' => $smzOrderId,
            'awbNumber' => $awbNumber,
            'courierPartner' => $courierPartner ?: 'Shipmozo Fulfillment',
            'currentStatus' => $currentStatus ?: 'PENDING_PICKUP',
            'expectedDeliveryDate' => $expectedDelivery,
            'scans' => $scans,
            'orderDetail' => $orderDetailData,
            'trackedAt' => gmdate('c'),
        ];
    }
}

if (!function_exists('kmShipmozoCancelOrder')) {
    function kmShipmozoCancelOrder($orderRef) {
        $orderRef = trim((string)$orderRef);
        $ledger = kmShipmozoReadJson('shipmozo_orders', false);
        $smzOrderId = '';
        $matched = null;
        foreach ($ledger as $rec) {
            if (($rec['shipmozoOrderId'] ?? '') === $orderRef || ($rec['orderId'] ?? '') === $orderRef || ($rec['orderNumber'] ?? '') === $orderRef) {
                $matched = $rec;
                $smzOrderId = (string)($rec['shipmozoOrderId'] ?? '');
                break;
            }
        }
        if ($smzOrderId === '') {
            return ['success' => true, 'skipped' => true, 'message' => 'No active Shipmozo order to cancel.'];
        }
        $cancelRes = kmShipmozoApiRequest('POST', 'cancel-order', ['order_id' => $smzOrderId]);
        if ($cancelRes['ok']) {
            kmShipmozoWithLock('shipmozo_orders', function() use ($smzOrderId) {
                $all = kmShipmozoReadJson('shipmozo_orders', false);
                foreach ($all as $i => $r) {
                    if (($r['shipmozoOrderId'] ?? '') === $smzOrderId) {
                        $all[$i]['shipmozoStatus'] = 'CANCELLED';
                        $all[$i]['updatedAt'] = gmdate('c');
                        break;
                    }
                }
                kmShipmozoWriteJson('shipmozo_orders', $all, false);
            });
            kmShipmozoSyncBackToOrderCollections(
                $matched['orderId'] ?? '',
                $matched['orderNumber'] ?? '',
                $matched['orderType'] ?? 'b2c',
                ['shipmozoStatus' => 'CANCELLED']
            );
        }
        return [
            'success' => $cancelRes['ok'],
            'error' => $cancelRes['error'] ?? '',
            'data' => $cancelRes['data'] ?? null,
        ];
    }
}
