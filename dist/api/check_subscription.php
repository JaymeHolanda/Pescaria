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
$revokedPaymentIds = [];
if ($foundByUid && !empty($foundByUid['revokedPaymentIds']) && is_array($foundByUid['revokedPaymentIds'])) {
    $revokedPaymentIds = array_merge($revokedPaymentIds, $foundByUid['revokedPaymentIds']);
}
if ($foundByEmail && !empty($foundByEmail['revokedPaymentIds']) && is_array($foundByEmail['revokedPaymentIds'])) {
    $revokedPaymentIds = array_merge($revokedPaymentIds, $foundByEmail['revokedPaymentIds']);
}
$revokedPaymentIds = array_values(array_unique(array_map('strval', $revokedPaymentIds)));

$isExplicitlyRevoked = ($found && isset($found['active']) && $found['active'] === false && (!empty($found['revokedAt']) || !empty($found['revoked'])));
if ($isExplicitlyRevoked && !empty($found['paymentId'])) {
    $revokedPaymentIds[] = (string)$found['paymentId'];
    $revokedPaymentIds = array_values(array_unique($revokedPaymentIds));
}

if (!$isExplicitlyRevoked && $found && !empty($found['active'])) {
    $planId = $found['planId'] ?? 'annual';
    $dur = (int)($found['durationDays'] ?? ($planId === 'monthly' ? 30 : 365));
    if ($dur <= 0) $dur = ($planId === 'monthly') ? 30 : 365;

    $exp = (float)($found['expiresAt'] ?? 0);
    if ($exp > $now) {
        $remMs = $exp - $now;
        $remDays = max(1, (int)ceil($remMs / (86400 * 1000)));
    } else {
        $act = (float)($found['activatedAt'] ?? ($found['grantedAt'] ?? $now));
        $elapsedMs = ($now >= $act) ? ($now - $act) : 0;
        $totalMs = $dur * 86400 * 1000;
        $remMs = max(0, $totalMs - $elapsedMs);
        $remDays = max(0, (int)ceil($remMs / (86400 * 1000)));
    }

    if ($planId === 'monthly' && $remDays > 30) {
        $remDays = 30;
    }

    if ($remDays > 0) {
        sendJsonResponse([
            'active' => true,
            'planId' => $planId,
            'isFreeGrant' => !empty($found['isFreeGrant']),
            'roleLabel' => $found['roleLabel'] ?? null,
            'durationDays' => $dur,
            'remainingDays' => $remDays,
            'expiresAt' => $exp > $now ? $exp : ($now + ($remDays * 86400 * 1000)),
            'paymentId' => $found['paymentId'] ?? null,
            'serverNow' => $now,
            'source' => 'mercadopago_hostinger'
        ]);
    }
}

// Caso ainda não esteja salvo localmente (ou tenha feito uma nova compra após revogação), consulta a API do Mercado Pago
if (!empty($uid)) {
    $mpSearch = callMercadoPagoApi('/v1/payments/search?sort=date_created&criteria=desc&limit=15', 'GET');
    if ($mpSearch['code'] === 200 && !empty($mpSearch['data']['results'])) {
        foreach ($mpSearch['data']['results'] as $payment) {
            $status = $payment['status'] ?? '';
            $extRef = $payment['external_reference'] ?? '';
            if ($status === 'approved' && strpos($extRef, $uid . '__') === 0) {
                $paymentId = (string)($payment['id'] ?? '');

                // Ignora pagamentos que já foram revogados anteriormente pelo Admin
                if (!empty($paymentId) && in_array($paymentId, $revokedPaymentIds, true)) {
                    continue;
                }

                // Se a conta estava revogada, só aceita um novo pagamento aprovado recentemente (últimos 30 min no relógio real)
                if ($isExplicitlyRevoked && !empty($payment['date_approved'])) {
                    $approvedUnix = strtotime($payment['date_approved']);
                    if ($approvedUnix && abs(time() - $approvedUnix) > 1800) {
                        continue;
                    }
                }

                $parts = explode('__', $extRef);
                $planId = trim($parts[1] ?? 'annual');
                $durationDays = ($planId === 'monthly') ? 30 : 365;
                $activatedAt = round(microtime(true) * 1000);
                $expiresAt = $activatedAt + ($durationDays * 86400 * 1000);
                $effectiveEmail = !empty($email) ? $email : ($found['email'] ?? ($payment['payer']['email'] ?? ''));
                $effectiveName = (!empty($found['name']) && $found['name'] !== 'Pescador') ? $found['name'] : ($payment['payer']['first_name'] ?? 'Assinante PRO');
                $roleLabel = 'Assinante PRO ' . ($planId === 'monthly' ? 'Mensal' : 'Anual') . ' (Mercado Pago)';

                $subscriptions[$uid] = [
                    'uid' => $uid,
                    'email' => $effectiveEmail,
                    'name' => $effectiveName,
                    'active' => true,
                    'revoked' => false,
                    'revokedAt' => null,
                    'isPro' => true,
                    'isFreeGrant' => false,
                    'isPaidSubscription' => true,
                    'planId' => $planId,
                    'planName' => $roleLabel,
                    'roleLabel' => $roleLabel,
                    'durationDays' => $durationDays,
                    'remainingDays' => $durationDays,
                    'activatedAt' => $activatedAt,
                    'grantedAt' => $activatedAt,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId,
                    'revokedPaymentIds' => $revokedPaymentIds
                ];
                if (!empty($effectiveEmail) && $effectiveEmail !== $uid && isset($subscriptions[$effectiveEmail])) {
                    unset($subscriptions[$effectiveEmail]);
                }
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
                    'displayName' => $effectiveName,
                    'active' => true,
                    'revoked' => false,
                    'revokedAt' => null,
                    'isPaidSubscription' => true,
                    'planId' => $planId,
                    'roleLabel' => $roleLabel,
                    'durationDays' => $durationDays,
                    'grantedAt' => $activatedAt,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId
                ]);

                sendJsonResponse([
                    'active' => true,
                    'planId' => $planId,
                    'roleLabel' => $roleLabel,
                    'durationDays' => $durationDays,
                    'remainingDays' => $durationDays,
                    'expiresAt' => $expiresAt,
                    'paymentId' => $paymentId,
                    'serverNow' => $now,
                    'source' => 'mercadopago_live_search'
                ]);
            }
        }
    }
}

if ($isExplicitlyRevoked) {
    sendJsonResponse(['active' => false, 'revoked' => true, 'durationDays' => 0, 'remainingDays' => 0, 'revokedAt' => $found['revokedAt'] ?? $now]);
}

sendJsonResponse(['active' => false, 'durationDays' => 0, 'remainingDays' => 0]);
