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

$foundUid = false;
$foundEmail = false;
foreach ($subs as $k => $item) {
    $itemEmail = strtolower(trim($item['email'] ?? ''));
    $itemUid = trim($item['uid'] ?? $k);
    if ((!empty($uid) && ($k === $uid || $itemUid === $uid)) || (!empty($email) && ($itemEmail === $email || strtolower($k) === $email))) {
        $subs[$k]['active'] = false;
        $subs[$k]['revoked'] = true;
        $subs[$k]['isPro'] = false;
        $subs[$k]['expiresAt'] = 0;
        $subs[$k]['revokedAt'] = $nowMs;
        if (!empty($uid) && ($k === $uid || $itemUid === $uid)) {
            $foundUid = true;
        }
        if (!empty($email) && (strtolower($k) === $email || $itemEmail === $email)) {
            $foundEmail = true;
        }
    }
}

if (!empty($uid) && !$foundUid) {
    $subs[$uid] = [
        'uid' => $uid,
        'email' => $email,
        'active' => false,
        'revoked' => true,
        'isPro' => false,
        'expiresAt' => 0,
        'revokedAt' => $nowMs
    ];
}
if (!empty($email) && !$foundEmail) {
    $subs[$email] = [
        'uid' => !empty($uid) ? $uid : $email,
        'email' => $email,
        'active' => false,
        'revoked' => true,
        'isPro' => false,
        'expiresAt' => 0,
        'revokedAt' => $nowMs
    ];
}

@file_put_contents($dataFile, json_encode($subs, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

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
