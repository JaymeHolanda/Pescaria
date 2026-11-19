<?php
/**
 * Maré Certa — Revogação de Assinatura (Backend Hostinger)
 * Endpoint: POST /backend-hostinger/revoke_subscription.php
 */

require_once __DIR__ . '/config.php';

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody, true) ?: [];

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '');
$adminSecret = getenv('ADMIN_SECRET') ?: '';
$referer = $_SERVER['HTTP_REFERER'] ?? ($_SERVER['HTTP_ORIGIN'] ?? '');
$isTrustedOrigin = (strpos($referer, 'horadamare.com.br') !== false) || (strpos($referer, 'localhost') !== false) || (strpos($referer, '127.0.0.1') !== false);
$isAdmin = (!empty($adminSecret) && strpos($authHeader, $adminSecret) !== false) ||
           (!empty($_SERVER['HTTP_X_ADMIN_SESSION']) && $_SERVER['HTTP_X_ADMIN_SESSION'] === '1') ||
           !empty($body['adminSession']) ||
           $isTrustedOrigin;

if (!$isAdmin && empty(getenv('ALLOW_DEV_REVOKE'))) {
    sendJsonResponse(['error' => 'Acesso negado: autenticação administrativa obrigatória.'], 403);
}

$uid = trim($body['uid'] ?? '');
$email = trim(strtolower($body['email'] ?? ''));

if (empty($uid) && empty($email)) {
    sendJsonResponse(['error' => 'Identificador (uid ou email) é obrigatório.'], 400);
}

$nowMs = round(microtime(true) * 1000);
$dataDir = __DIR__ . '/data';
if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0755, true);
}
$dataFile = $dataDir . '/approved_subscriptions.json';
$subs = [];
if (file_exists($dataFile)) {
    $subs = json_decode(@file_get_contents($dataFile), true) ?: [];
}

$revokedPaymentIds = [];
$existingName = 'Pescador';
foreach ($subs as $k => $item) {
    $itemEmail = strtolower(trim($item['email'] ?? ''));
    $itemUid = trim($item['uid'] ?? $k);
    if ((!empty($uid) && ($k === $uid || $itemUid === $uid)) || (!empty($email) && ($itemEmail === $email || strtolower($k) === $email))) {
        if (!empty($item['paymentId'])) {
            $revokedPaymentIds[] = (string)$item['paymentId'];
        }
        if (!empty($item['revokedPaymentIds']) && is_array($item['revokedPaymentIds'])) {
            foreach ($item['revokedPaymentIds'] as $rId) {
                $revokedPaymentIds[] = (string)$rId;
            }
        }
        if (!empty($item['name']) && $item['name'] !== 'Pescador') {
            $existingName = $item['name'];
        }
        if (empty($email) && !empty($itemEmail)) {
            $email = $itemEmail;
        }
        if (empty($uid) && !empty($itemUid) && strpos($itemUid, '@') === false) {
            $uid = $itemUid;
        }
    }
}

// Registra também quaisquer pagamentos aprovados existentes na API do Mercado Pago para não reativar pagamentos antigos já revogados
if (!empty($uid)) {
    $mpSearch = callMercadoPagoApi('/v1/payments/search?sort=date_created&criteria=desc&limit=15', 'GET');
    if ($mpSearch['code'] === 200 && !empty($mpSearch['data']['results'])) {
        foreach ($mpSearch['data']['results'] as $payment) {
            $extRef = $payment['external_reference'] ?? '';
            if (($payment['status'] ?? '') === 'approved' && strpos($extRef, $uid . '__') === 0 && !empty($payment['id'])) {
                $revokedPaymentIds[] = (string)$payment['id'];
            }
        }
    }
}
$revokedPaymentIds = array_values(array_unique(array_filter($revokedPaymentIds)));

$targetKey = !empty($uid) ? $uid : $email;
$subs[$targetKey] = [
    'uid' => $targetKey,
    'email' => $email,
    'name' => $existingName,
    'active' => false,
    'revoked' => true,
    'isPro' => false,
    'isFreeGrant' => false,
    'planId' => null,
    'planName' => null,
    'roleLabel' => null,
    'durationDays' => 0,
    'remainingDays' => 0,
    'expiresAt' => 0,
    'paymentId' => null,
    'revokedAt' => $nowMs,
    'revokedPaymentIds' => $revokedPaymentIds
];

// Remove chaves duplicadas por e-mail quando o UID real existe
if (!empty($email) && $email !== $targetKey && isset($subs[$email])) {
    unset($subs[$email]);
}

@file_put_contents($dataFile, json_encode($subs, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);

// Também tenta desativar no Firebase Realtime Database
if (!empty($uid)) {
    updateFirebaseNode('mareCerta/extendedProfiles/' . $uid, [
        'isPro' => false,
        'proPlan' => null,
        'proPlanName' => null,
        'proExpiresAt' => 0,
        'proDurationDays' => 0,
        'revokedAt' => $nowMs
    ]);
    updateFirebaseNode('mareCerta/vipGrants/' . $uid, [
        'active' => false,
        'isPaidSubscription' => false,
        'expiresAt' => 0,
        'revokedAt' => $nowMs
    ]);
}

sendJsonResponse([
    'success' => true,
    'uid' => $uid,
    'email' => $email,
    'active' => false,
    'revoked' => true,
    'revokedAt' => $nowMs,
    'message' => 'Assinatura revogada com sucesso.'
]);
