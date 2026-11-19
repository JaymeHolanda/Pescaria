<?php
/**
 * Maré Certa — Consulta de Assinatura Ativa (Backend Hostinger)
 * Endpoint: GET /backend-hostinger/check_subscription.php?uid=...&email=...
 */

require_once __DIR__ . '/config.php';

$uid = trim($_GET['uid'] ?? '');
$email = trim(strtolower($_GET['email'] ?? ''));

if (empty($uid) && empty($email)) {
    sendJsonResponse(['error' => 'Parâmetro uid ou email é obrigatório.'], 400);
}

$dataFile = __DIR__ . '/data/approved_subscriptions.json';
if (!is_dir(dirname($dataFile))) {
    @mkdir(dirname($dataFile), 0755, true);
}
$subscriptions = file_exists($dataFile) ? (json_decode(file_get_contents($dataFile), true) ?: []) : [];

$now = round(microtime(true) * 1000);
$foundByUid = (!empty($uid) && isset($subscriptions[$uid])) ? $subscriptions[$uid] : null;
$foundByEmail = null;
if (!empty($email)) {
    if (isset($subscriptions[$email])) {
        $foundByEmail = $subscriptions[$email];
    } else {
        foreach ($subscriptions as $sub) {
            if (!empty($sub['email']) && strtolower($sub['email']) === $email) {
                $foundByEmail = $sub;
                break;
            }
        }
    }
}

$found = $foundByUid ?: $foundByEmail;
if ($foundByUid && $foundByEmail) {
    $uidRevokedAt = (!empty($foundByUid['revokedAt']) && isset($foundByUid['active']) && $foundByUid['active'] === false) ? (float)$foundByUid['revokedAt'] : 0;
    $emailRevokedAt = (!empty($foundByEmail['revokedAt']) && isset($foundByEmail['active']) && $foundByEmail['active'] === false) ? (float)$foundByEmail['revokedAt'] : 0;
    $maxRevokedAt = max($uidRevokedAt, $emailRevokedAt);
    $maxGrantedAt = max((float)($foundByUid['activatedAt'] ?? ($foundByUid['grantedAt'] ?? 0)), (float)($foundByEmail['activatedAt'] ?? ($foundByEmail['grantedAt'] ?? 0)));
    if ($maxRevokedAt > 0 && $maxRevokedAt >= $maxGrantedAt) {
        $found = ($uidRevokedAt >= $emailRevokedAt) ? $foundByUid : $foundByEmail;
    }
}

$isExplicitlyRevoked = ($found && isset($found['active']) && $found['active'] === false && (!empty($found['revokedAt']) || !empty($found['revoked'])));
$revokedTimestamp = $isExplicitlyRevoked ? (float)($found['revokedAt'] ?? 0) : 0;

if (!$isExplicitlyRevoked && $found && !empty($found['active']) && (!isset($found['expiresAt']) || $found['expiresAt'] > $now)) {
    sendJsonResponse([
        'active' => true,
        'planId' => $found['planId'] ?? 'annual',
        'isFreeGrant' => !empty($found['isFreeGrant']),
        'roleLabel' => $found['roleLabel'] ?? null,
        'durationDays' => $found['durationDays'] ?? 365,
        'expiresAt' => $found['expiresAt'] ?? null,
        'paymentId' => $found['paymentId'] ?? null,
        'source' => 'mercadopago_hostinger'
    ]);
}

// Caso ainda não esteja salvo localmente (ou tenha feito uma nova compra após revogação), consulta a API do Mercado Pago
if (!empty($uid)) {
    $mpSearch = callMercadoPagoApi('/v1/payments/search?sort=date_created&criteria=desc&limit=15', 'GET');
    if ($mpSearch['code'] === 200 && !empty($mpSearch['data']['results'])) {
        foreach ($mpSearch['data']['results'] as $payment) {
            $status = $payment['status'] ?? '';
            $extRef = $payment['external_reference'] ?? '';
            if ($status === 'approved' && strpos($extRef, $uid . '__') === 0) {
                $paymentApprovedTime = !empty($payment['date_approved']) ? (strtotime($payment['date_approved']) * 1000) : $now;
                $paymentId = (string)($payment['id'] ?? '');

                // Se a conta foi revogada após este pagamento antigo, ignora este pagamento
                if ($isExplicitlyRevoked && $revokedTimestamp > 0 && $paymentApprovedTime <= ($revokedTimestamp + 5000)) {
                    continue;
                }

                $parts = explode('__', $extRef);
                $planId = trim($parts[1] ?? 'annual');
                $durationDays = ($planId === 'monthly') ? 30 : 365;
                $activatedAt = round(microtime(true) * 1000);
                $expiresAt = $activatedAt + ($durationDays * 86400 * 1000);
                $effectiveEmail = !empty($email) ? $email : ($payment['payer']['email'] ?? '');

                $subscriptions[$uid] = [
                    'uid' => $uid,
                    'email' => $effectiveEmail,
                    'name' => $payment['payer']['first_name'] ?? 'Assinante PRO',
                    'active' => true,
                    'revoked' => false,
                    'revokedAt' => null,
                    'planId' => $planId,
                    'durationDays' => $durationDays,
                    'activatedAt' => $activatedAt,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId
                ];
                @file_put_contents($dataFile, json_encode($subscriptions, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);

                updateFirebaseNode('mareCerta/extendedProfiles/' . $uid, [
                    'isPro' => true,
                    'revoked' => false,
                    'proRevokedAt' => null,
                    'proPlan' => $planId,
                    'proDurationDays' => $durationDays,
                    'proActivatedAt' => $activatedAt,
                    'proExpiresAt' => $expiresAt,
                    'proPaymentId' => $paymentId
                ]);

                updateFirebaseNode('mareCerta/vipGrants/' . $uid, [
                    'key' => $uid,
                    'uid' => $uid,
                    'email' => $effectiveEmail,
                    'displayName' => $payment['payer']['first_name'] ?? 'Assinante PRO',
                    'active' => true,
                    'revoked' => false,
                    'revokedAt' => null,
                    'isPaidSubscription' => true,
                    'planId' => $planId,
                    'roleLabel' => 'Assinante PRO ' . ($planId === 'monthly' ? 'Mensal' : 'Anual') . ' (Mercado Pago)',
                    'durationDays' => $durationDays,
                    'grantedAt' => $activatedAt,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId
                ]);

                sendJsonResponse([
                    'active' => true,
                    'planId' => $planId,
                    'durationDays' => $durationDays,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId,
                    'source' => 'mercadopago_live_search'
                ]);
            }
        }
    }
}

if ($isExplicitlyRevoked) {
    sendJsonResponse(['active' => false, 'revoked' => true, 'revokedAt' => $found['revokedAt'] ?? $now]);
}

sendJsonResponse(['active' => false]);
