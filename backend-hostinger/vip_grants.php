<?php
/**
 * Maré Certa — Mapa Centralizado de Assinaturas & Cortesias VIP (Backend Hostinger)
 * Endpoint: GET /api/mp/vip_grants
 */

require_once __DIR__ . '/config.php';

$dataFile = __DIR__ . '/data/approved_subscriptions.json';
$subs = [];

if (file_exists($dataFile)) {
    $raw = @file_get_contents($dataFile);
    $decoded = json_decode($raw, true);
    if (is_array($decoded)) {
        $subs = $decoded;
    }
}

$serverNow = round(microtime(true) * 1000);
foreach ($subs as $k => &$sub) {
    if (!is_array($sub)) continue;
    if (!empty($sub['active']) && empty($sub['revoked'])) {
        $dur = (int)($sub['durationDays'] ?? (($sub['planId'] ?? '') === 'monthly' ? 30 : 365));
        if ($dur <= 0) $dur = 30;
        $act = (float)($sub['activatedAt'] ?? ($sub['grantedAt'] ?? $serverNow));
        // Só desconta tempo decorrido se activatedAt estiver no mesmo referencial de relógio do servidor
        $elapsedMs = ($serverNow >= $act && ($serverNow - $act) < (3650 * 86400 * 1000)) ? ($serverNow - $act) : 0;
        $totalMs = $dur * 86400 * 1000;
        $remMs = max(0, $totalMs - $elapsedMs);
        $remDays = max(0, (int)ceil($remMs / (86400 * 1000)));
        $sub['durationDays'] = $dur;
        $sub['remainingDays'] = $remDays;
        $sub['serverNow'] = $serverNow;
        if ($remDays <= 0) {
            $sub['active'] = false;
            $sub['expired'] = true;
            $sub['durationDays'] = 0;
            $sub['remainingDays'] = 0;
            $sub['expiresAt'] = 0;
        }
    } else {
        $sub['active'] = false;
        $sub['durationDays'] = 0;
        $sub['remainingDays'] = 0;
        $sub['expiresAt'] = 0;
        $sub['serverNow'] = $serverNow;
    }
}
unset($sub);

sendJsonResponse($subs);
