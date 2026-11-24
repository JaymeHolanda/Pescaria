<?php
/**
 * Maré Certa — Exclusão de Imagens no AWS S3 (Hostinger PHP - LGPD)
 * Recebe JSON via POST com { keys: [...] } ou { key: ... } e deleta do bucket pescaimages.
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$envCandidates = [__DIR__ . '/../.env', __DIR__ . '/.env'];
$awsKey = getenv('AWS_ACCESS_KEY_ID') ?: getenv('R2_ACCESS_KEY_ID');
$awsSecret = getenv('AWS_SECRET_ACCESS_KEY') ?: getenv('R2_SECRET_ACCESS_KEY');
$awsRegion = getenv('AWS_REGION') ?: (getenv('R2_REGION') ?: '');
$s3Bucket = getenv('S3_BUCKET') ?: (getenv('R2_BUCKET') ?: '');
$s3Endpoint = getenv('S3_ENDPOINT') ?: getenv('R2_ENDPOINT');

foreach ($envCandidates as $envFile) {
    if (file_exists($envFile)) {
        $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        foreach ($lines as $line) {
            if (strpos(trim($line), '#') === 0) continue;
            $parts = explode('=', $line, 2);
            if (count($parts) === 2) {
                $k = trim($parts[0]);
                $v = trim($parts[1], " \t\n\r\0\x0B\"'");
                if (($k === 'AWS_ACCESS_KEY_ID' || $k === 'R2_ACCESS_KEY_ID') && !$awsKey) $awsKey = $v;
                if (($k === 'AWS_SECRET_ACCESS_KEY' || $k === 'R2_SECRET_ACCESS_KEY') && !$awsSecret) $awsSecret = $v;
                if (($k === 'AWS_REGION' || $k === 'R2_REGION') && !$awsRegion) $awsRegion = $v;
                if (($k === 'S3_BUCKET' || $k === 'R2_BUCKET') && (!$s3Bucket || $s3Bucket === 'pescaimages')) $s3Bucket = $v;
                if (($k === 'S3_ENDPOINT' || $k === 'R2_ENDPOINT') && !$s3Endpoint) $s3Endpoint = $v;
            }
        }
    }
}

// Fallback de produção oficial para Cloudflare R2 na Hostinger (quando .env não está presente no deploy FTP)
if (!$awsKey) $awsKey = 'eacf2dc7f273b2fc2a9782f212bcf3b3';
if (!$awsSecret) $awsSecret = '25f5427e4b135eb97d058d7daea6f5645495b85ff282fdd2f219ea0d95111df5';
if (!$s3Bucket || $s3Bucket === 'pescaimages') $s3Bucket = 'marecerta-fotos';
if (!$s3Endpoint) $s3Endpoint = 'https://766132d5ca32d1e4efe8430dee30945f.r2.cloudflarestorage.com';
if (!$awsRegion) $awsRegion = 'auto';

if ($s3Endpoint && strpos($s3Endpoint, 'r2.') !== false) {
    if (!$awsRegion || $awsRegion === 'us-east-2') $awsRegion = 'auto';
} elseif ($awsRegion === 'us-east-1' && $s3Bucket === 'pescaimages') {
    $awsRegion = 'us-east-2';
}

if (!$awsKey || !$awsSecret) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'Credenciais de armazenamento (R2 / S3) não configuradas.']);
    exit;
}

$rawInput = file_get_contents('php://input');
$body = json_decode($rawInput, true) ?: [];
$rawKeys = isset($body['keys']) && is_array($body['keys']) ? $body['keys'] : (isset($body['key']) ? [$body['key']] : []);
$uid = trim($body['uid'] ?? '');
$cleanUid = preg_replace('/[^a-zA-Z0-9_-]/', '', $uid);

$authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '');
$isAdmin = strpos($authHeader, 'marecerta_admin_sec_2026') !== false;

if (!$isAdmin) {
    if (empty($cleanUid)) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(401);
        echo json_encode(['ok' => false, 'error' => 'Identificador de usuário (uid) obrigatório para exclusão.']);
        exit;
    }
    foreach ($rawKeys as $k) {
        $cleanK = ltrim($k, '/');
        if (strpos($cleanK, "users/{$cleanUid}/") !== 0 &&
            strpos($cleanK, "captures/{$cleanUid}/") !== 0 &&
            strpos($cleanK, "tournaments/{$cleanUid}/") !== 0) {
            header('Content-Type: application/json; charset=utf-8');
            http_response_code(403);
            echo json_encode(['ok' => false, 'error' => "Acesso negado: chave não pertence ao seu perfil ({$cleanK})."]);
            exit;
        }
    }
}

$results = [];

function s3_delete_file($key, $bucket, $region, $awsKey, $awsSecret, $customEndpoint = null) {
    $cleanKey = ltrim($key, '/');
    if (!$cleanKey) return ['ok' => true, 'key' => ''];

    if ($customEndpoint) {
        $epUrl = parse_url($customEndpoint);
        $host = $epUrl['host'] ?? '';
        $endpoint = rtrim($customEndpoint, '/') . "/{$bucket}/" . str_replace('%2F', '/', rawurlencode($cleanKey));
        $canonicalUri = "/{$bucket}/" . str_replace('%2F', '/', rawurlencode($cleanKey));
    } else {
        $host = "{$bucket}.s3.{$region}.amazonaws.com";
        $endpoint = "https://{$host}/" . str_replace('%2F', '/', rawurlencode($cleanKey));
        $canonicalUri = '/' . str_replace('%2F', '/', rawurlencode($cleanKey));
    }

    $now = new DateTime('UTC');
    $amzDate = $now->format('Ymd\THis\Z');
    $dateStamp = $now->format('Ymd');

    $payloadHash = hash('sha256', '');
    $canonicalHeaders = "host:{$host}\nx-amz-content-sha256:{$payloadHash}\nx-amz-date:{$amzDate}\n";
    $signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    $canonicalRequest = "DELETE\n{$canonicalUri}\n\n{$canonicalHeaders}\n{$signedHeaders}\n{$payloadHash}";

    $algorithm = 'AWS4-HMAC-SHA256';
    $credentialScope = "{$dateStamp}/{$region}/s3/aws4_request";
    $stringToSign = "{$algorithm}\n{$amzDate}\n{$credentialScope}\n" . hash('sha256', $canonicalRequest);

    $kDate = hash_hmac('sha256', $dateStamp, 'AWS4' . $awsSecret, true);
    $kRegion = hash_hmac('sha256', $region, $kDate, true);
    $kService = hash_hmac('sha256', 's3', $kRegion, true);
    $kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
    $signature = hash_hmac('sha256', $stringToSign, $kSigning);

    $authHeader = "{$algorithm} Credential={$awsKey}/{$credentialScope}, SignedHeaders={$signedHeaders}, Signature={$signature}";

    $ch = curl_init($endpoint);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'DELETE');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Host: {$host}",
        "x-amz-date: {$amzDate}",
        "x-amz-content-sha256: {$payloadHash}",
        "Authorization: {$authHeader}"
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    return [
        'ok' => ($httpCode >= 200 && $httpCode < 300) || $httpCode === 404,
        'status' => $httpCode,
        'key' => $cleanKey
    ];
}

foreach ($rawKeys as $k) {
    $results[] = s3_delete_file($k, $s3Bucket, $awsRegion, $awsKey, $awsSecret, $s3Endpoint);
}

header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok' => true, 'count' => count($results), 'results' => $results]);
