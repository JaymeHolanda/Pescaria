<?php
/**
 * Maré Certa — Criação de Preferência de Pagamento (Checkout Pro Oficial)
 * Endpoint: POST /backend-hostinger/create_preference.php
 */

require_once __DIR__ . '/config.php';

$rawInput = file_get_contents('php://input');
$body = json_decode($rawInput, true) ?: [];

$uid = trim($body['uid'] ?? '');
$email = trim($body['email'] ?? '');
$name = trim($body['name'] ?? 'Pescador PRO');
$planId = trim($body['planId'] ?? 'annual');
$returnUrl = trim($body['returnUrl'] ?? '');

if (empty($uid)) {
    sendJsonResponse(['error' => 'Identificador de usuário (uid) é obrigatório.'], 400);
}

if (!isset($PRO_PLANS[$planId])) {
    $planId = 'annual';
}

$plan = $PRO_PLANS[$planId];

// Define a URL base para retorno do cliente após pagar
$isLocal = empty($returnUrl) || strpos($returnUrl, 'localhost') !== false || strpos($returnUrl, '127.0.0.1') !== false;
$safeReturnBase = $isLocal ? 'https://horadamare.com.br/' : $returnUrl;

$sep = strpos($safeReturnBase, '?') !== false ? '&' : '?';
$successUrl = $safeReturnBase . $sep . 'status=approved&plan=' . $planId;
$failureUrl = $safeReturnBase . $sep . 'status=failure';
$pendingUrl = $safeReturnBase . $sep . 'status=pending';

// Identificador único atrelando o usuário ao plano
$externalReference = $uid . '__' . $planId;

// Se o token atual for do Vendedor de Teste (3806448974), usa SEMPRE o e-mail do Comprador de Teste oficial
// para que ambas as partes (Vendedor e Comprador) sejam @testuser.com no Mercado Pago
$isTestSellerToken = substr(MP_ACCESS_TOKEN, -10) === '3806448974';
$payerEmail = $isTestSellerToken
    ? (defined('MP_TEST_BUYER_EMAIL') ? MP_TEST_BUYER_EMAIL : 'test_user_4665524128243257713@testuser.com')
    : ((!empty($email) && filter_var($email, FILTER_VALIDATE_EMAIL)) ? $email : 'cliente@horadamare.com.br');

$preferencePayload = [
    'items' => [
        [
            'id' => $plan['id'],
            'title' => $plan['title'],
            'description' => $plan['description'],
            'quantity' => 1,
            'unit_price' => (float)$plan['price'],
            'currency_id' => 'BRL'
        ]
    ],
    'payer' => [
        'email' => $payerEmail,
        'name' => $name
    ],
    'external_reference' => $externalReference,
    'back_urls' => [
        'success' => $successUrl,
        'failure' => $failureUrl,
        'pending' => $pendingUrl
    ],
    'auto_return' => 'approved',
    'statement_descriptor' => 'MARE CERTA PRO',
    'notification_url' => 'https://horadamare.com.br/api/mp/webhook'
];

$mpResponse = callMercadoPagoApi('/checkout/preferences', 'POST', $preferencePayload);

if ($mpResponse['code'] >= 200 && $mpResponse['code'] < 300) {
    $prefData = $mpResponse['data'];
    // Para contas de teste modernas (@testuser.com), o Checkout Pro funciona no init_point com ambos sendo test_user
    $checkoutUrl = $prefData['init_point'] ?? $prefData['sandbox_init_point'] ?? null;

    sendJsonResponse([
        'success' => true,
        'preference_id' => $prefData['id'] ?? null,
        'checkout_url' => $checkoutUrl,
        'init_point' => $prefData['init_point'] ?? null,
        'sandbox_init_point' => $prefData['sandbox_init_point'] ?? null,
        'is_test_seller' => $isTestSellerToken,
        'plan' => $plan,
        'external_reference' => $externalReference
    ]);
} else {
    sendJsonResponse([
        'error' => 'Falha ao gerar cobrança no Mercado Pago.',
        'details' => $mpResponse['data']
    ], 500);
}
