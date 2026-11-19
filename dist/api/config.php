<?php
/**
 * Maré Certa — Configuração Oficial da API Mercado Pago e Firebase
 * Hospedagem: Hostinger (cPanel / hPanel)
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Session, X-Admin-Token');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Carregamento de variáveis de ambiente do .env ou getenv()
$envFile = __DIR__ . '/../.env';
$mpToken = getenv('MERCADOPAGO_ACCESS_TOKEN') ?: getenv('MP_ACCESS_TOKEN');
$mpPublicKey = getenv('MERCADOPAGO_PUBLIC_KEY') ?: getenv('MP_PUBLIC_KEY');
$mpSandboxMode = getenv('MP_SANDBOX_MODE');

if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        $parts = explode('=', $line, 2);
        if (count($parts) === 2) {
            $k = trim($parts[0]);
            $v = trim($parts[1], " \t\n\r\0\x0B\"'");
            if (($k === 'MERCADOPAGO_ACCESS_TOKEN' || $k === 'MP_ACCESS_TOKEN') && !$mpToken) $mpToken = $v;
            if (($k === 'MERCADOPAGO_PUBLIC_KEY' || $k === 'MP_PUBLIC_KEY') && !$mpPublicKey) $mpPublicKey = $v;
            if ($k === 'MP_SANDBOX_MODE' && $mpSandboxMode === false) $mpSandboxMode = $v;
        }
    }
}

// Credenciais da Aplicação no Mercado Pago (com fallback para credenciais de teste no servidor Hostinger onde .env não é versionado)
define('MP_ACCESS_TOKEN', $mpToken ?: 'APP_USR-3736774688506968-103020-a50140e5ee32e6aa9500e4011dde7027-3806448974');
define('MP_PUBLIC_KEY', $mpPublicKey ?: 'APP_USR-ac76adfb-81e9-4440-96ff-1949cb948fc8');
define('MP_TEST_BUYER_EMAIL', 'test_user_4665524128243257713@testuser.com');
define('MP_SANDBOX_MODE', $mpSandboxMode !== 'false');

// Banco de Dados Firebase Realtime Database
define('FIREBASE_RTDB_URL', 'https://teste-b81e2-default-rtdb.firebaseio.com');

// Planos Oficiais do Clube Pescador PRO
$PRO_PLANS = [
    'annual' => [
        'id' => 'annual',
        'title' => 'Clube Pescador PRO — Plano Anual (44% OFF)',
        'description' => 'Acesso completo de 1 ano (365 dias) ao Clube Pescador PRO',
        'price' => 99.90,
        'durationDays' => 365
    ],
    'monthly' => [
        'id' => 'monthly',
        'title' => 'Clube Pescador PRO — Plano Mensal',
        'description' => 'Acesso de 30 dias sem fidelidade ao Clube Pescador PRO',
        'price' => 14.90,
        'durationDays' => 30
    ]
];

function sendJsonResponse($data, $statusCode = 200) {
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function callMercadoPagoApi($endpoint, $method = 'GET', $payload = null) {
    $url = 'https://api.mercadopago.com' . $endpoint;
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    curl_setopt($ch, CURLOPT_TIMEOUT, 20);

    $headers = [
        'Authorization: Bearer ' . MP_ACCESS_TOKEN,
        'Content-Type: application/json'
    ];

    if ($payload !== null) {
        $jsonPayload = json_encode($payload);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $jsonPayload);
        $headers[] = 'Content-Length: ' . strlen($jsonPayload);
    }

    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [
        'code' => $httpCode,
        'data' => json_decode($response, true)
    ];
}

function updateFirebaseNode($path, $payload) {
    $url = FIREBASE_RTDB_URL . '/' . ltrim($path, '/') . '.json';
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'PATCH');
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
    curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [
        'code' => $httpCode,
        'data' => json_decode($response, true)
    ];
}
