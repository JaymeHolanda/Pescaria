<?php
/**
 * Maré Certa — Concessão / Aprovação de Assinatura PRO (Painel Admin & Hostinger)
 * Endpoint: POST /api/mp/simulate_approval
 */

require_once __DIR__ . '/config.php';

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody, true) ?: [];

$uid = trim($body['uid'] ?? '');
$email = trim(strtolower($body['email'] ?? ''));
$name = trim($body['name'] ?? ($body['displayName'] ?? 'Pescador VIP'));
$planId = trim($body['planId'] ?? 'annual');
$durationDays = (int)($body['durationDays'] ?? ($planId === 'monthly' ? 30 : 365));
if ($durationDays <= 0) {
    $durationDays = 365;
}
$isFreeGrant = !empty($body['isFreeGrant']);
$roleLabel = trim($body['roleLabel'] ?? ($isFreeGrant ? 'PRO Cortesia (Liberado pelo Admin)' : 'Assinante PRO (Mercado Pago Oficial)'));
$paymentId = trim((string)($body['paymentId'] ?? ('admin-' . round(microtime(true) * 1000))));

if (empty($uid) && empty($email)) {
    sendJsonResponse(['error' => 'Identificador (uid ou email) é obrigatório.'], 400);
}

$targetKey = !empty($uid) ? $uid : $email;
$nowMs = round(microtime(true) * 1000);
$expiresAt = $nowMs + ($durationDays * 86400 * 1000);

$dataDir = __DIR__ . '/data';
if (!is_dir($dataDir)) {
    @mkdir($dataDir, 0755, true);
}
$dataFile = $dataDir . '/approved_subscriptions.json';
$subs = [];
if (file_exists($dataFile)) {
    $subs = json_decode(@file_get_contents($dataFile), true) ?: [];
}

$record = [
    'uid' => $targetKey,
    'email' => $email,
    'name' => $name,
    'active' => true,
    'revoked' => false,
    'planId' => $planId,
    'planName' => $roleLabel,
    'isFreeGrant' => $isFreeGrant,
    'roleLabel' => $roleLabel,
    'durationDays' => $durationDays,
    'activatedAt' => $nowMs,
    'grantedAt' => $nowMs,
    'expiresAt' => $expiresAt,
    'paymentId' => $paymentId,
    'revokedAt' => null
];

$subs[$targetKey] = $record;
if (!empty($email) && $email !== $targetKey) {
    $subs[$email] = $record;
}

@file_put_contents($dataFile, json_encode($subs, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));

if (!empty($uid)) {
    updateFirebaseNode('mareCerta/extendedProfiles/' . $uid, [
        'isPro' => true,
        'proPlan' => $isFreeGrant ? 'vip_cortesia' : $planId,
        'proPlanName' => $roleLabel,
        'proDurationDays' => $durationDays,
        'proActivatedAt' => $nowMs,
        'proExpiresAt' => $expiresAt,
        'proPaymentId' => $paymentId,
        'revokedAt' => null
    ]);
    updateFirebaseNode('mareCerta/vipGrants/' . $uid, $record);
}

sendJsonResponse([
    'success' => true,
    'uid' => $targetKey,
    'active' => true,
    'planId' => $planId,
    'durationDays' => $durationDays,
    'expiresAt' => $expiresAt,
    'roleLabel' => $roleLabel
]);
