<?php
/**
 * KOGNITI MINDS PRIVATE LIMITED - Shared Order & E-Book Sale Notification Library
 * Dispatches real-time Admin Email (via Resend) & Automated WhatsApp alerts
 * across B2C, B2B, ONDC, and E-Book purchases with atomic idempotency.
 */

if (!function_exists('kmAlertStorageDir')) {
    function kmAlertStorageDir() {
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
        return $candidates[0];
    }
}

if (!function_exists('kmAlertResolveEnv')) {
    function kmAlertResolveEnv($key) {
        if (function_exists('resolveEnvKey')) {
            $v = resolveEnvKey($key);
            if ($v !== '') return $v;
        }
        $keysToCheck = [$key, 'REDIRECT_' . $key, 'VITE_' . $key, strtolower($key), strtoupper($key)];
        foreach ($keysToCheck as $k) {
            $v = getenv($k);
            if ($v !== false && trim($v) !== '') return trim($v);
            if (isset($_ENV[$k]) && trim((string)$_ENV[$k]) !== '') return trim((string)$_ENV[$k]);
            if (isset($_SERVER[$k]) && trim((string)$_SERVER[$k]) !== '') return trim((string)$_SERVER[$k]);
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
            $userHome,
            $userHome ? $userHome . '/public_html' : null,
            $userHome ? $userHome . '/domains/kognitiminds.com/public_html' : null,
        ]));
        $fileNames = ['.env', '.env.production', '.env.local', 'data/.env', 'data/storage/.env', 'public/.env'];
        foreach ($baseDirs as $dir) {
            if (!is_dir($dir)) continue;
            foreach ($fileNames as $fn) {
                $fp = $dir . '/' . $fn;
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
                            if (($vn === $key || $vn === 'VITE_' . $key || $vn === strtolower($key)) && $vv !== '') {
                                return $vv;
                            }
                        }
                    }
                }
            }
        }
        return '';
    }
}

if (!function_exists('kmGetOrderAlertSettings')) {
    function kmGetOrderAlertSettings() {
        $dir = kmAlertStorageDir();
        $fp = $dir . '/order_alert_settings.json';
        $defaults = [
            'emailEnabled' => true,
            'adminEmails' => ['support@kognitiminds.com'],
            'sendCustomerOrderEmail' => true,
            'whatsappEnabled' => true,
            'whatsappNumber' => '919931648595',
            'whatsappProvider' => 'none',
            'callmebotApiKey' => '',
            'metaPhoneNumberId' => '',
            'metaAccessToken' => '',
            'metaTemplateName' => '',
            'metaTemplateLang' => 'en',
            'twilioAccountSid' => '',
            'twilioAuthToken' => '',
            'twilioFromNumber' => '',
            'webhookUrl' => '',
            'webhookSecret' => '',
            'updatedAt' => '',
            'updatedBy' => '',
        ];
        if (file_exists($fp) && is_readable($fp)) {
            $parsed = json_decode((string)@file_get_contents($fp), true);
            if (is_array($parsed)) {
                $defaults = array_merge($defaults, $parsed);
            }
        }

        // Allow server .env overrides when configured
        $envEmails = kmAlertResolveEnv('ADMIN_ALERT_EMAILS');
        if ($envEmails !== '') {
            $list = array_values(array_filter(array_map('trim', explode(',', $envEmails))));
            if (!empty($list)) $defaults['adminEmails'] = $list;
        }
        $envWaNum = kmAlertResolveEnv('WHATSAPP_ALERT_NUMBER');
        if ($envWaNum !== '') $defaults['whatsappNumber'] = preg_replace('/\D/', '', $envWaNum);

        if (empty($defaults['callmebotApiKey']) && kmAlertResolveEnv('CALLMEBOT_API_KEY') !== '') {
            $defaults['callmebotApiKey'] = kmAlertResolveEnv('CALLMEBOT_API_KEY');
            if ($defaults['whatsappProvider'] === 'none') $defaults['whatsappProvider'] = 'callmebot';
        }
        if (empty($defaults['metaAccessToken']) && kmAlertResolveEnv('META_WA_ACCESS_TOKEN') !== '') {
            $defaults['metaAccessToken'] = kmAlertResolveEnv('META_WA_ACCESS_TOKEN');
            $defaults['metaPhoneNumberId'] = kmAlertResolveEnv('META_WA_PHONE_ID');
            if ($defaults['whatsappProvider'] === 'none') $defaults['whatsappProvider'] = 'meta_cloud';
        }
        if (empty($defaults['webhookUrl']) && kmAlertResolveEnv('WHATSAPP_WEBHOOK_URL') !== '') {
            $defaults['webhookUrl'] = kmAlertResolveEnv('WHATSAPP_WEBHOOK_URL');
            if (empty($defaults['webhookSecret'])) $defaults['webhookSecret'] = kmAlertResolveEnv('WHATSAPP_WEBHOOK_SECRET');
            if ($defaults['whatsappProvider'] === 'none') $defaults['whatsappProvider'] = 'webhook';
        }
        if (empty($defaults['twilioAccountSid']) && kmAlertResolveEnv('TWILIO_ACCOUNT_SID') !== '') {
            $defaults['twilioAccountSid'] = kmAlertResolveEnv('TWILIO_ACCOUNT_SID');
            $defaults['twilioAuthToken'] = kmAlertResolveEnv('TWILIO_AUTH_TOKEN');
            $defaults['twilioFromNumber'] = kmAlertResolveEnv('TWILIO_WA_FROM');
            if ($defaults['whatsappProvider'] === 'none') $defaults['whatsappProvider'] = 'twilio';
        }

        if (!is_array($defaults['adminEmails']) || empty($defaults['adminEmails'])) {
            $defaults['adminEmails'] = ['support@kognitiminds.com'];
        }
        return $defaults;
    }
}

if (!function_exists('kmSaveOrderAlertSettings')) {
    function kmSaveOrderAlertSettings($settings) {
        $dir = kmAlertStorageDir();
        $fp = $dir . '/order_alert_settings.json';
        $cleanEmails = [];
        foreach ((array)($settings['adminEmails'] ?? []) as $em) {
            $clean = str_replace(["\r", "\n", "\0"], '', trim((string)$em));
            if (filter_var($clean, FILTER_VALIDATE_EMAIL)) $cleanEmails[] = $clean;
        }
        if (empty($cleanEmails)) $cleanEmails = ['support@kognitiminds.com'];

        $waDigits = preg_replace('/\D/', '', (string)($settings['whatsappNumber'] ?? '919931648595'));
        if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;

        $validProviders = ['none', 'callmebot', 'meta_cloud', 'twilio', 'webhook'];
        $provider = in_array($settings['whatsappProvider'] ?? 'none', $validProviders, true)
            ? $settings['whatsappProvider']
            : 'none';

        $toSave = [
            'emailEnabled' => isset($settings['emailEnabled']) ? (bool)$settings['emailEnabled'] : true,
            'adminEmails' => array_values(array_unique($cleanEmails)),
            'sendCustomerOrderEmail' => isset($settings['sendCustomerOrderEmail']) ? (bool)$settings['sendCustomerOrderEmail'] : true,
            'whatsappEnabled' => isset($settings['whatsappEnabled']) ? (bool)$settings['whatsappEnabled'] : true,
            'whatsappNumber' => $waDigits ?: '919931648595',
            'whatsappProvider' => $provider,
            'callmebotApiKey' => trim((string)($settings['callmebotApiKey'] ?? '')),
            'metaPhoneNumberId' => trim((string)($settings['metaPhoneNumberId'] ?? '')),
            'metaAccessToken' => trim((string)($settings['metaAccessToken'] ?? '')),
            'metaTemplateName' => trim((string)($settings['metaTemplateName'] ?? '')),
            'metaTemplateLang' => trim((string)($settings['metaTemplateLang'] ?? 'en')) ?: 'en',
            'twilioAccountSid' => trim((string)($settings['twilioAccountSid'] ?? '')),
            'twilioAuthToken' => trim((string)($settings['twilioAuthToken'] ?? '')),
            'twilioFromNumber' => trim((string)($settings['twilioFromNumber'] ?? '')),
            'webhookUrl' => trim((string)($settings['webhookUrl'] ?? '')),
            'webhookSecret' => trim((string)($settings['webhookSecret'] ?? '')),
            'updatedAt' => gmdate('c'),
            'updatedBy' => trim((string)($settings['updatedBy'] ?? 'Admin')),
        ];
        @file_put_contents($fp, json_encode($toSave, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX);
        return $toSave;
    }
}

if (!function_exists('kmDispatchResendMulti')) {
    function kmDispatchResendMulti($toList, $subject, $htmlBody, $replyTo = '') {
        $apiKey = kmAlertResolveEnv('RESEND_API_KEY');
        if ($apiKey === '') {
            return ['sent' => false, 'error' => 'RESEND_API_KEY not configured on server'];
        }
        $cleanList = [];
        foreach ((array)$toList as $addr) {
            $clean = str_replace(["\r", "\n", "\0"], '', trim((string)$addr));
            if (filter_var($clean, FILTER_VALIDATE_EMAIL)) $cleanList[] = $clean;
        }
        if (empty($cleanList)) {
            return ['sent' => false, 'error' => 'No valid recipient emails'];
        }
        $rawFrom = kmAlertResolveEnv('EMAIL_FROM') ?: 'Kogniti Minds Orders <support@kognitiminds.com>';
        $from = (strpos($rawFrom, 'resend.dev') === false && strpos($rawFrom, 'example.com') === false)
            ? $rawFrom
            : 'Kogniti Minds Orders <support@kognitiminds.com>';

        $payload = [
            'from' => $from,
            'to' => array_values(array_unique($cleanList)),
            'subject' => str_replace(["\r", "\n", "\0"], '', trim((string)$subject)),
            'html' => $htmlBody,
        ];
        $cleanReply = str_replace(["\r", "\n", "\0"], '', trim((string)$replyTo));
        if (filter_var($cleanReply, FILTER_VALIDATE_EMAIL)) {
            $payload['reply_to'] = $cleanReply;
        }

        $ch = curl_init('https://api.resend.com/emails');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            'Authorization: Bearer ' . trim($apiKey),
            'Content-Type: application/json'
        ]);
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);

        if ($resp !== false && $code >= 200 && $code < 300) {
            return ['sent' => true, 'error' => ''];
        }
        $data = json_decode((string)$resp, true) ?: [];
        return ['sent' => false, 'error' => $err ?: ($data['message'] ?? ($data['error'] ?? "HTTP $code"))];
    }
}

if (!function_exists('kmDispatchWhatsAppMessage')) {
    function kmDispatchWhatsAppMessage($settings, $textBody, $metaParams = [], $structuredOrder = []) {
        if (empty($settings['whatsappEnabled'])) {
            return ['sent' => false, 'provider' => 'none', 'error' => 'WhatsApp alerts disabled in settings'];
        }
        $provider = $settings['whatsappProvider'] ?? 'none';
        $targetPhone = preg_replace('/\D/', '', (string)($settings['whatsappNumber'] ?? '919931648595'));
        if (strlen($targetPhone) === 10) $targetPhone = '91' . $targetPhone;

        if ($provider === 'none') {
            return ['sent' => false, 'provider' => 'none', 'error' => 'WhatsApp API provider not configured yet in Admin → Order Alerts'];
        }

        if ($provider === 'callmebot') {
            $apiKey = trim((string)($settings['callmebotApiKey'] ?? ''));
            if ($apiKey === '' || $targetPhone === '') {
                return ['sent' => false, 'provider' => 'callmebot', 'error' => 'CallMeBot API key or WhatsApp number missing'];
            }
            $url = 'https://api.callmebot.com/whatsapp.php?phone=' . urlencode($targetPhone) . '&text=' . urlencode($textBody) . '&apikey=' . urlencode($apiKey);
            $ch = curl_init($url);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 12);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($resp !== false && $code >= 200 && $code < 300 && stripos((string)$resp, 'error') === false) {
                return ['sent' => true, 'provider' => 'callmebot', 'error' => ''];
            }
            return ['sent' => false, 'provider' => 'callmebot', 'error' => $err ?: trim(strip_tags((string)$resp)) ?: "HTTP $code"];
        }

        if ($provider === 'meta_cloud') {
            $phoneId = trim((string)($settings['metaPhoneNumberId'] ?? ''));
            $token = trim((string)($settings['metaAccessToken'] ?? ''));
            $tplName = trim((string)($settings['metaTemplateName'] ?? ''));
            $tplLang = trim((string)($settings['metaTemplateLang'] ?? 'en')) ?: 'en';
            if ($phoneId === '' || $token === '' || $targetPhone === '') {
                return ['sent' => false, 'provider' => 'meta_cloud', 'error' => 'Meta Phone Number ID or Access Token missing'];
            }
            $endpoint = "https://graph.facebook.com/v20.0/{$phoneId}/messages";
            if ($tplName !== '') {
                $components = [];
                if (!empty($metaParams)) {
                    $paramsPayload = [];
                    foreach ($metaParams as $pVal) {
                        $paramsPayload[] = ['type' => 'text', 'text' => (string)$pVal];
                    }
                    $components[] = ['type' => 'body', 'parameters' => $paramsPayload];
                }
                $body = [
                    'messaging_product' => 'whatsapp',
                    'to' => $targetPhone,
                    'type' => 'template',
                    'template' => [
                        'name' => $tplName,
                        'language' => ['code' => $tplLang],
                        ...(!empty($components) ? ['components' => $components] : []),
                    ],
                ];
            } else {
                $body = [
                    'messaging_product' => 'whatsapp',
                    'to' => $targetPhone,
                    'type' => 'text',
                    'text' => ['preview_url' => true, 'body' => $textBody],
                ];
            }
            $ch = curl_init($endpoint);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_HTTPHEADER, [
                'Authorization: Bearer ' . $token,
                'Content-Type: application/json'
            ]);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body));
            curl_setopt($ch, CURLOPT_TIMEOUT, 15);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($resp !== false && $code >= 200 && $code < 300) {
                return ['sent' => true, 'provider' => 'meta_cloud', 'error' => ''];
            }
            $d = json_decode((string)$resp, true) ?: [];
            return ['sent' => false, 'provider' => 'meta_cloud', 'error' => $err ?: ($d['error']['message'] ?? "HTTP $code")];
        }

        if ($provider === 'twilio') {
            $sid = trim((string)($settings['twilioAccountSid'] ?? ''));
            $auth = trim((string)($settings['twilioAuthToken'] ?? ''));
            $from = trim((string)($settings['twilioFromNumber'] ?? ''));
            if ($sid === '' || $auth === '' || $from === '' || $targetPhone === '') {
                return ['sent' => false, 'provider' => 'twilio', 'error' => 'Twilio SID, Auth Token, or From number missing'];
            }
            $fromFormatted = strpos($from, 'whatsapp:') === 0 ? $from : ('whatsapp:' . (strpos($from, '+') === 0 ? $from : '+' . $from));
            $toFormatted = 'whatsapp:+' . $targetPhone;
            $ch = curl_init("https://api.twilio.com/2010-04-01/Accounts/{$sid}/Messages.json");
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_USERPWD, $sid . ':' . $auth);
            curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query([
                'From' => $fromFormatted,
                'To' => $toFormatted,
                'Body' => $textBody,
            ]));
            curl_setopt($ch, CURLOPT_TIMEOUT, 15);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($resp !== false && $code >= 200 && $code < 300) {
                return ['sent' => true, 'provider' => 'twilio', 'error' => ''];
            }
            $d = json_decode((string)$resp, true) ?: [];
            return ['sent' => false, 'provider' => 'twilio', 'error' => $err ?: ($d['message'] ?? "HTTP $code")];
        }

        if ($provider === 'webhook') {
            $url = trim((string)($settings['webhookUrl'] ?? ''));
            if ($url === '' || !filter_var($url, FILTER_VALIDATE_URL)) {
                return ['sent' => false, 'provider' => 'webhook', 'error' => 'Invalid or empty WhatsApp Webhook URL'];
            }
            $headers = ['Content-Type: application/json'];
            $secret = trim((string)($settings['webhookSecret'] ?? ''));
            if ($secret !== '') {
                $headers[] = 'Authorization: Bearer ' . $secret;
            }
            $payload = array_merge($structuredOrder, [
                'event' => 'order_placed',
                'whatsappNumber' => '+' . $targetPhone,
                'messageText' => $textBody,
                'timestamp' => gmdate('c'),
            ]);
            $ch = curl_init($url);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_POST, true);
            curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
            curl_setopt($ch, CURLOPT_TIMEOUT, 12);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            $resp = curl_exec($ch);
            $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $err = curl_error($ch);
            curl_close($ch);
            if ($resp !== false && $code >= 200 && $code < 300) {
                return ['sent' => true, 'provider' => 'webhook', 'error' => ''];
            }
            return ['sent' => false, 'provider' => 'webhook', 'error' => $err ?: "HTTP $code"];
        }

        return ['sent' => false, 'provider' => $provider, 'error' => 'Unsupported provider'];
    }
}

if (!function_exists('dispatchOrderSaleAlerts')) {
    function dispatchOrderSaleAlerts($orderData, $forceTest = false) {
        $dir = kmAlertStorageDir();
        $logFile = $dir . '/order_alert_logs.json';

        $orderType = strtolower(trim((string)($orderData['orderType'] ?? 'b2c')));
        if (!in_array($orderType, ['b2c', 'b2b', 'ebook', 'ondc'], true)) $orderType = 'b2c';

        $orderId = trim((string)($orderData['orderId'] ?? ''));
        $orderNumber = trim((string)($orderData['orderNumber'] ?? $orderId));
        if ($orderNumber === '') $orderNumber = 'KM-ORD-' . time();

        $fp = @fopen($logFile, 'c+');
        $logs = [];
        if ($fp) {
            @flock($fp, LOCK_EX);
            $raw = stream_get_contents($fp);
            $decoded = json_decode((string)$raw, true);
            if (is_array($decoded)) $logs = array_values($decoded);
        }

        // Idempotency guard so retries never spam duplicate alerts
        if (!$forceTest) {
            foreach ($logs as $existing) {
                if (($existing['orderNumber'] ?? '') === $orderNumber && (!empty($existing['emailSent']) || !empty($existing['whatsappSent']))) {
                    if ($fp) { @flock($fp, LOCK_UN); fclose($fp); }
                    return ['success' => true, 'alreadyNotified' => true, 'log' => $existing];
                }
            }
        }

        $settings = kmGetOrderAlertSettings();
        $customerName = trim((string)($orderData['customerName'] ?? 'Customer'));
        $customerEmail = trim((string)($orderData['customerEmail'] ?? ''));
        $customerPhone = trim((string)($orderData['customerPhone'] ?? ''));
        $totalAmount = (float)($orderData['totalAmount'] ?? 0);
        $itemsSummary = trim((string)($orderData['itemsSummary'] ?? 'Order Items'));
        $paymentId = trim((string)($orderData['paymentId'] ?? ''));
        $invoiceNumber = trim((string)($orderData['invoiceNumber'] ?? ''));
        $shippingCity = trim((string)($orderData['shippingCity'] ?? ''));

        $typeLabels = [
            'ebook' => ['badge' => 'E-BOOK DIGITAL SALE', 'emoji' => '📚', 'color' => '#5B2C48'],
            'b2c' => ['badge' => 'NEW B2C CONSUMER ORDER', 'emoji' => '🛒', 'color' => '#0284C7'],
            'b2b' => ['badge' => 'NEW B2B WHOLESALE ORDER', 'emoji' => '🏢', 'color' => '#D97706'],
            'ondc' => ['badge' => 'NEW ONDC NETWORK ORDER', 'emoji' => '🌐', 'color' => '#059669'],
        ];
        $meta = $typeLabels[$orderType];

        $totalFormatted = 'INR ' . number_format($totalAmount, 2);
        $waText = "{$meta['emoji']} *{$meta['badge']}*\n"
            . "*Order No:* #{$orderNumber}\n"
            . ($invoiceNumber !== '' ? "*Invoice:* {$invoiceNumber}\n" : '')
            . "*Customer:* {$customerName}\n"
            . ($customerPhone !== '' ? "*Phone:* {$customerPhone}\n" : '')
            . ($customerEmail !== '' ? "*Email:* {$customerEmail}\n" : '')
            . ($shippingCity !== '' ? "*Location:* {$shippingCity}\n" : '')
            . "*Items:* {$itemsSummary}\n"
            . "*Total Paid:* Rs. " . number_format($totalAmount, 2) . "\n"
            . ($paymentId !== '' ? "*Payment Ref:* {$paymentId}\n" : '')
            . "View in Admin: https://www.kognitiminds.com/admin";

        // 1. Send Admin Email Alert
        $emailRes = ['sent' => false, 'error' => 'Email alerts disabled'];
        if (!empty($settings['emailEnabled'])) {
            $subject = "[{$meta['badge']}] Order #{$orderNumber} — Rs. " . number_format($totalAmount, 2) . " ({$customerName})";
            $html = '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;max-width:620px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">'
                . '<div style="background:' . $meta['color'] . ';padding:22px 26px;color:#FFFFFF;">'
                . '<div style="font-size:11px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:#FDE68A;">Kogniti Minds Real-Time Order Alert</div>'
                . '<h2 style="margin:6px 0 0;font-size:20px;color:#FFFFFF;">' . htmlspecialchars($meta['badge']) . ' — #' . htmlspecialchars($orderNumber) . '</h2>'
                . '</div>'
                . '<div style="padding:22px 26px;color:#1E293B;font-size:14px;line-height:1.55;">'
                . '<p style="margin-top:0;">A new order has been placed and verified on <strong>www.kognitiminds.com</strong>:</p>'
                . '<table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:13px;border:1px solid #CBD5E1;margin:12px 0;">'
                . '<tr style="background:#F8FAFC;"><td style="width:36%;color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Order Number</strong></td><td style="font-weight:800;color:#0B2348;border-bottom:1px solid #E2E8F0;font-family:monospace;">#' . htmlspecialchars($orderNumber) . '</td></tr>'
                . ($invoiceNumber !== '' ? '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>GST Invoice No</strong></td><td style="font-weight:700;border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($invoiceNumber) . '</td></tr>' : '')
                . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Customer Name</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($customerName) . '</td></tr>'
                . '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Email</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($customerEmail ?: 'N/A') . '</td></tr>'
                . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Phone / Mobile</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($customerPhone ?: 'N/A') . '</td></tr>'
                . ($shippingCity !== '' ? '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Delivery Location</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($shippingCity) . '</td></tr>' : '')
                . '<tr style="background:#F8FAFC;"><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Items Summary</strong></td><td style="border-bottom:1px solid #E2E8F0;">' . htmlspecialchars($itemsSummary) . '</td></tr>'
                . '<tr><td style="color:#475569;border-bottom:1px solid #E2E8F0;"><strong>Total Amount (incl. GST)</strong></td><td style="font-weight:800;color:#059669;font-size:15px;border-bottom:1px solid #E2E8F0;">₹' . number_format($totalAmount, 2) . '</td></tr>'
                . '<tr><td style="color:#475569;"><strong>Payment Reference</strong></td><td style="font-family:monospace;">' . htmlspecialchars($paymentId ?: 'Razorpay / Verified') . '</td></tr>'
                . '</table>'
                . '<div style="margin-top:16px;"><a href="https://www.kognitiminds.com/admin" style="display:inline-block;background:#0B2348;color:#FFFFFF;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700;font-size:13px;">View Order in Admin Dashboard &rarr;</a></div>'
                . '</div></div>';
            $emailRes = kmDispatchResendMulti($settings['adminEmails'], $subject, $html, $customerEmail);

            // Optional B2C/B2B Customer Confirmation Email
            if (!$forceTest && !empty($settings['sendCustomerOrderEmail']) && in_array($orderType, ['b2c', 'b2b'], true) && filter_var($customerEmail, FILTER_VALIDATE_EMAIL)) {
                $custSubject = "[Kogniti Minds] Order Confirmed #{$orderNumber} — ₹" . number_format($totalAmount, 2);
                $custHtml = '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;max-width:600px;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;background:#FFFFFF;">'
                    . '<div style="background:linear-gradient(135deg,#0B2348 0%,#0284C7 100%);padding:22px 26px;color:#FFFFFF;">'
                    . '<h2 style="margin:0;font-size:20px;color:#FFFFFF;">Order Confirmed — #' . htmlspecialchars($orderNumber) . '</h2>'
                    . '</div><div style="padding:22px 26px;color:#1E293B;font-size:14px;line-height:1.6;">'
                    . '<p style="margin-top:0;">Dear <strong>' . htmlspecialchars($customerName) . '</strong>,</p>'
                    . '<p>Thank you for ordering from <strong>Kogniti Minds Private Limited</strong>! Your order has been confirmed and queued for dispatch.</p>'
                    . '<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;padding:14px;margin:14px 0;">'
                    . '<div><strong>Order Number:</strong> #' . htmlspecialchars($orderNumber) . '</div>'
                    . '<div><strong>Items:</strong> ' . htmlspecialchars($itemsSummary) . '</div>'
                    . '<div><strong>Total Paid (incl. GST):</strong> ₹' . number_format($totalAmount, 2) . '</div>'
                    . '</div>'
                    . '<p style="margin-bottom:0;">Track your shipment & download your GST Tax Invoice anytime at <a href="https://www.kognitiminds.com/orders" style="color:#0284C7;font-weight:700;">www.kognitiminds.com/orders</a>.</p>'
                    . '</div></div>';
                kmDispatchResendMulti([$customerEmail], $custSubject, $custHtml, 'support@kognitiminds.com');
            }
        }

        // 2. Send Automated WhatsApp Push Notification
        $waRes = kmDispatchWhatsAppMessage(
            $settings,
            $waText,
            [$orderNumber, $customerName, 'Rs. ' . number_format($totalAmount, 2), $itemsSummary],
            [
                'orderType' => $orderType,
                'orderNumber' => $orderNumber,
                'customerName' => $customerName,
                'customerEmail' => $customerEmail,
                'customerPhone' => $customerPhone,
                'totalAmount' => $totalAmount,
                'itemsSummary' => $itemsSummary,
                'paymentId' => $paymentId,
                'invoiceNumber' => $invoiceNumber,
            ]
        );

        $logEntry = [
            'id' => 'alt_' . bin2hex(random_bytes(5)),
            'orderId' => $orderId ?: $orderNumber,
            'orderNumber' => $orderNumber,
            'orderType' => $orderType,
            'customerName' => $customerName,
            'customerEmail' => $customerEmail,
            'customerPhone' => $customerPhone,
            'totalAmount' => $totalAmount,
            'itemsSummary' => $itemsSummary,
            'paymentId' => $paymentId,
            'invoiceNumber' => $invoiceNumber,
            'emailSent' => !empty($emailRes['sent']),
            'emailError' => (string)($emailRes['error'] ?? ''),
            'whatsappSent' => !empty($waRes['sent']),
            'whatsappProvider' => (string)($waRes['provider'] ?? 'none'),
            'whatsappError' => (string)($waRes['error'] ?? ''),
            'whatsappPreviewText' => $waText,
            'createdAt' => gmdate('c'),
        ];

        array_unshift($logs, $logEntry);
        if (count($logs) > 200) $logs = array_slice($logs, 0, 200);
        if ($fp) {
            rewind($fp);
            ftruncate($fp, 0);
            fwrite($fp, json_encode(array_values($logs), JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
            fflush($fp);
            @flock($fp, LOCK_UN);
            fclose($fp);
        }

        return ['success' => true, 'alreadyNotified' => false, 'log' => $logEntry];
    }
}
