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

sendJsonResponse($subs);
