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
$rawPlanId = trim($body['planId'] ?? '');
$durationDays = (int)($body['durationDays'] ?? ($rawPlanId === 'monthly' ? 30 : 365));
if ($durationDays <= 0) {
    $durationDays = ($rawPlanId === 'monthly') ? 30 : 365;
}
$planId = !empty($rawPlanId) ? $rawPlanId : ($durationDays <= 31 ? 'monthly' : 'annual');
$isFreeGrant = !empty($body['isFreeGrant']);
$defaultLabel = $isFreeGrant
    ? 'PRO Cortesia (' . ($durationDays === 3 ? '3 dias' : ($durationDays <= 31 ? '1 mês' : ($durationDays >= 3000 ? 'Vitalício' : '1 ano'))) . ')'
    : 'Assinante PRO ' . ($planId === 'monthly' ? 'Mensal' : 'Anual') . ' (Mercado Pago)';
$roleLabel = trim($body['roleLabel'] ?? $defaultLabel);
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

$prevRevokedIds = $subs[$targetKey]['revokedPaymentIds'] ?? [];
if (!is_array($prevRevokedIds)) {
    $prevRevokedIds = [];
}

$record = [
    'uid' => $targetKey,
    'email' => $email ?: ($subs[$targetKey]['email'] ?? ''),
    'name' => $name,
    'active' => true,
    'revoked' => false,
    'isPro' => true,
    'planId' => $planId,
    'planName' => $roleLabel,
    'isFreeGrant' => $isFreeGrant,
    'isPaidSubscription' => !$isFreeGrant,
    'roleLabel' => $roleLabel,
    'durationDays' => $durationDays,
    'remainingDays' => $durationDays,
    'activatedAt' => $nowMs,
    'grantedAt' => $nowMs,
    'expiresAt' => $expiresAt,
    'paymentId' => $paymentId,
    'revokedAt' => null,
    'revokedPaymentIds' => $prevRevokedIds
];

$subs[$targetKey] = $record;
// Remove chaves duplicadas por e-mail para evitar conflitos e duplicidade no Painel Admin
if (!empty($email) && $email !== $targetKey && isset($subs[$email])) {
    unset($subs[$email]);
}

@file_put_contents($dataFile, json_encode($subs, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);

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
