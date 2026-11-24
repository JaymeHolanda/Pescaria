<?php
/**
 * Maré Certa — Upload de Imagens para AWS S3 (Hostinger PHP)
 * Recebe JSON via POST com { dataUrl, folder, filename } e envia para o bucket pescaimages.
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Carrega variáveis do ambiente ou do arquivo .env (raiz ou pasta api)
$envCandidates = [__DIR__ . '/../.env', __DIR__ . '/.env'];
$awsKey = getenv('AWS_ACCESS_KEY_ID') ?: getenv('R2_ACCESS_KEY_ID');
$awsSecret = getenv('AWS_SECRET_ACCESS_KEY') ?: getenv('R2_SECRET_ACCESS_KEY');
$awsRegion = getenv('AWS_REGION') ?: (getenv('R2_REGION') ?: '');
$s3Bucket = getenv('S3_BUCKET') ?: (getenv('R2_BUCKET') ?: '');
$s3Endpoint = getenv('S3_ENDPOINT') ?: getenv('R2_ENDPOINT');
$s3PublicDomain = getenv('S3_PUBLIC_DOMAIN') ?: getenv('R2_PUBLIC_DOMAIN');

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
                if (($k === 'S3_PUBLIC_DOMAIN' || $k === 'R2_PUBLIC_DOMAIN') && !$s3PublicDomain) $s3PublicDomain = $v;
            }
        }
    }
}

// Fallback de produção oficial para Cloudflare R2 na Hostinger (quando .env não está presente no deploy FTP)
if (!$awsKey) $awsKey = 'eacf2dc7f273b2fc2a9782f212bcf3b3';
if (!$awsSecret) $awsSecret = '25f5427e4b135eb97d058d7daea6f5645495b85ff282fdd2f219ea0d95111df5';
if (!$s3Bucket || $s3Bucket === 'pescaimages') $s3Bucket = 'marecerta-fotos';
if (!$s3Endpoint) $s3Endpoint = 'https://766132d5ca32d1e4efe8430dee30945f.r2.cloudflarestorage.com';
if (!$s3PublicDomain) $s3PublicDomain = 'https://pub-96e3d07f43c143abbc30dc1f760c9da9.r2.dev';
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

// Rota GET: Visualização/Proxy Autenticado de Imagens do S3
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $key = $_GET['key'] ?? '';
    if (!$key && !empty($_GET['url'])) {
        $parsed = parse_url($_GET['url']);
        $key = ltrim($parsed['path'] ?? '', '/');
    }
    $key = ltrim($key, '/');
    if (!$key || strpos($key, '..') !== false) {
        header('Content-Type: application/json; charset=utf-8');
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Chave S3 ausente ou inválida.']);
        exit;
    }

    if ($s3Endpoint) {
        $epUrl = parse_url($s3Endpoint);
        $host = $epUrl['host'] ?? '';
        $endpoint = rtrim($s3Endpoint, '/') . "/{$s3Bucket}/" . str_replace('%2F', '/', rawurlencode($key));
        $canonicalUri = "/{$s3Bucket}/" . str_replace('%2F', '/', rawurlencode($key));
    } else {
        $host = "{$s3Bucket}.s3.{$awsRegion}.amazonaws.com";
        $endpoint = "https://{$host}/" . str_replace('%2F', '/', rawurlencode($key));
        $canonicalUri = "/" . str_replace('%2F', '/', rawurlencode($key));
    }
    $amzDate = gmdate('Ymd\THis\Z');
    $dateStamp = gmdate('Ymd');
    $payloadHash = hash('sha256', '');

    $canonicalHeaders = "host:{$host}\nx-amz-content-sha256:{$payloadHash}\nx-amz-date:{$amzDate}\n";
    $signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
    $canonicalRequest = "GET\n{$canonicalUri}\n\n{$canonicalHeaders}\n{$signedHeaders}\n{$payloadHash}";

    $algorithm = 'AWS4-HMAC-SHA256';
    $credentialScope = "{$dateStamp}/{$awsRegion}/s3/aws4_request";
    $stringToSign = "{$algorithm}\n{$amzDate}\n{$credentialScope}\n" . hash('sha256', $canonicalRequest);

    $kDate = hash_hmac('sha256', $dateStamp, "AWS4{$awsSecret}", true);
    $kRegion = hash_hmac('sha256', $awsRegion, $kDate, true);
    $kService = hash_hmac('sha256', 's3', $kRegion, true);
    $kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
    $signature = hash_hmac('sha256', $stringToSign, $kSigning);

    $authorization = "{$algorithm} Credential={$awsKey}/{$credentialScope}, SignedHeaders={$signedHeaders}, Signature={$signature}";

    $ch = curl_init($endpoint);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'GET');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HTTPHEADER, [
        "Host: {$host}",
        "x-amz-date: {$amzDate}",
        "x-amz-content-sha256: {$payloadHash}",
        "Authorization: {$authorization}"
    ]);

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: 'image/webp';
    curl_close($ch);

    if ($httpCode === 200) {
        header("Content-Type: {$contentType}");
        header("Cache-Control: public, max-age=31536000, immutable");
        echo $response;
        exit;
    }

    header('Content-Type: application/json; charset=utf-8');
    http_response_code($httpCode ?: 404);
    echo json_encode(['ok' => false, 'error' => "Imagem não encontrada (HTTP {$httpCode})."]);
    exit;
}

header('Content-Type: application/json; charset=utf-8');

$input = json_decode(file_get_contents('php://input'), true) ?: [];

// Rota de Deleção S3/R2 (LGPD / Exclusão de Troféus e Contas - Protegida)
if ($_SERVER['REQUEST_METHOD'] === 'DELETE' || (!empty($input['keys']) || !empty($input['key']) || ($input['action'] ?? '') === 'delete')) {
    $rawKeys = !empty($input['keys']) && is_array($input['keys']) ? $input['keys'] : (!empty($input['key']) ? [$input['key']] : []);
    $keys = array_values(array_filter(array_map(function($k) { return ltrim((string)$k, '/\\'); }, $rawKeys)));
    $uid = trim($input['uid'] ?? '');
    $cleanUid = preg_replace('/[^a-zA-Z0-9_-]/', '', $uid);

    $authHeader = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '');
    $adminSecret = getenv('ADMIN_SECRET') ?: '';
    $isAdmin = !empty($adminSecret) && strpos($authHeader, $adminSecret) !== false;

    if (!$isAdmin) {
        if (empty($cleanUid)) {
            http_response_code(401);
            echo json_encode(['ok' => false, 'error' => 'Identificador de usuário (uid) obrigatório para exclusão.']);
            exit;
        }
        foreach ($keys as $k) {
            $cleanK = ltrim($k, '/');
            if (strpos($cleanK, "users/{$cleanUid}/") !== 0 &&
                strpos($cleanK, "captures/{$cleanUid}/") !== 0 &&
                strpos($cleanK, "tournaments/{$cleanUid}/") !== 0) {
                http_response_code(403);
                echo json_encode(['ok' => false, 'error' => "Acesso negado: chave não pertence ao seu perfil ({$cleanK})."]);
                exit;
            }
        }
    }

    $deletedResults = [];
    foreach ($keys as $k) {
        $delKey = str_replace('%2F', '/', rawurlencode($k));
        if ($s3Endpoint) {
            $epUrl = parse_url($s3Endpoint);
            $host = $epUrl['host'] ?? '';
            $endpoint = rtrim($s3Endpoint, '/') . "/{$s3Bucket}/{$delKey}";
            $canonicalUri = "/{$s3Bucket}/{$delKey}";
        } else {
            $host = "{$s3Bucket}.s3.{$awsRegion}.amazonaws.com";
            $endpoint = "https://{$host}/{$delKey}";
            $canonicalUri = "/{$delKey}";
        }

        $amzDate = gmdate('Ymd\THis\Z');
        $dateStamp = gmdate('Ymd');
        $payloadHash = hash('sha256', '');

        $canonicalHeaders = "host:{$host}\nx-amz-content-sha256:{$payloadHash}\nx-amz-date:{$amzDate}\n";
        $signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
        $canonicalRequest = "DELETE\n{$canonicalUri}\n\n{$canonicalHeaders}\n{$signedHeaders}\n{$payloadHash}";

        $algorithm = 'AWS4-HMAC-SHA256';
        $credentialScope = "{$dateStamp}/{$awsRegion}/s3/aws4_request";
        $stringToSign = "{$algorithm}\n{$amzDate}\n{$credentialScope}\n" . hash('sha256', $canonicalRequest);

        $kDate = hash_hmac('sha256', $dateStamp, "AWS4{$awsSecret}", true);
        $kRegion = hash_hmac('sha256', $awsRegion, $kDate, true);
        $kService = hash_hmac('sha256', 's3', $kRegion, true);
        $kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
        $signature = hash_hmac('sha256', $stringToSign, $kSigning);

        $authorization = "{$algorithm} Credential={$awsKey}/{$credentialScope}, SignedHeaders={$signedHeaders}, Signature={$signature}";

        $ch = curl_init($endpoint);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'DELETE');
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, [
            "Host: {$host}",
            "x-amz-date: {$amzDate}",
            "x-amz-content-sha256: {$payloadHash}",
            "Authorization: {$authorization}"
        ]);
        curl_exec($ch);
        $hCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $deletedResults[] = ['key' => $k, 'ok' => ($hCode === 204 || $hCode === 200 || $hCode === 404), 'httpCode' => $hCode];
    }

    echo json_encode(['ok' => true, 'count' => count($keys), 'results' => $deletedResults]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Método não permitido']);
    exit;
}

$dataUrl = $input['dataUrl'] ?? '';
$rawFolder = (string)($input['folder'] ?? 'trophies');
$parts = array_filter(explode('/', str_replace('\\', '/', $rawFolder)));
$cleanParts = array_map(function($p) { return preg_replace('/[^a-zA-Z0-9_-]/', '', trim($p)); }, $parts);
$folder = implode('/', array_filter($cleanParts)) ?: 'trophies';
$filename = preg_replace('/[^a-zA-Z0-9._-]/', '', $input['filename'] ?? (time() . '-' . bin2hex(random_bytes(4)) . '.webp'));

if (!$dataUrl || !preg_match('/^data:([^;]+);base64,(.+)$/', $dataUrl, $matches)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'DataURL inválido ou ausente.']);
    exit;
}

function stripExifFromImageBuffer($body, $contentType) {
    if (strlen($body) < 16) return $body;

    // 1. Sanitização WebP (Container RIFF): remove chunks EXIF, XMP, ICCP
    if (strpos($contentType, 'webp') !== false || (substr($body, 0, 4) === 'RIFF' && substr($body, 8, 4) === 'WEBP')) {
        $offset = 12;
        $chunks = [];
        $removedAny = false;
        $len = strlen($body);

        while ($offset + 8 <= $len) {
            $fourcc = substr($body, $offset, 4);
            $sizeArr = unpack('V', substr($body, $offset + 4, 4));
            $chunkSize = $sizeArr[1] ?? 0;
            $totalChunkLen = 8 + $chunkSize + ($chunkSize % 2);
            if ($offset + $totalChunkLen > $len) break;

            if ($fourcc === 'EXIF' || $fourcc === 'XMP ' || $fourcc === 'ICCP') {
                $removedAny = true;
            } else {
                $chunks[] = substr($body, $offset, $totalChunkLen);
            }
            $offset += $totalChunkLen;
        }

        if ($removedAny) {
            $payload = implode('', $chunks);
            $newHeader = 'RIFF' . pack('V', strlen($payload) + 4) . 'WEBP';
            return $newHeader . $payload;
        }
    }

    // 2. Sanitização JPEG: remove segmentos APP1 (EXIF / GPS) e APP2 (ICC Profile)
    if (strpos($contentType, 'jpeg') !== false || strpos($contentType, 'jpg') !== false || (ord($body[0]) === 0xFF && ord($body[1]) === 0xD8)) {
        $offset = 2;
        $segments = [substr($body, 0, 2)];
        $removedAny = false;
        $len = strlen($body);

        while ($offset + 4 <= $len) {
            if (ord($body[$offset]) !== 0xFF) break;
            $marker = ord($body[$offset + 1]);
            if ($marker === 0xDA) { // SOS
                $segments[] = substr($body, $offset);
                break;
            }
            if ($marker === 0xD8 || $marker === 0xD9 || ($marker >= 0xD0 && $marker <= 0xD7)) {
                $segments[] = substr($body, $offset, 2);
                $offset += 2;
                continue;
            }
            $lenArr = unpack('n', substr($body, $offset + 2, 2));
            $segLen = $lenArr[1] ?? 0;
            $totalSegLen = 2 + $segLen;
            if ($offset + $totalSegLen > $len) break;

            if ($marker === 0xE1 || $marker === 0xE2 || $marker === 0xED) {
                $removedAny = true;
            } else {
                $segments[] = substr($body, $offset, $totalSegLen);
            }
            $offset += $totalSegLen;
        }

        if ($removedAny) {
            return implode('', $segments);
        }
    }

    return $body;
}

$contentType = $matches[1] ?: 'image/webp';
$body = stripExifFromImageBuffer(base64_decode($matches[2]), $contentType);
$key = "{$folder}/{$filename}";

// Assinatura AWS Signature V4
if ($s3Endpoint) {
    $epUrl = parse_url($s3Endpoint);
    $host = $epUrl['host'] ?? '';
    $endpoint = rtrim($s3Endpoint, '/') . "/{$s3Bucket}/" . str_replace('%2F', '/', rawurlencode($key));
    $canonicalUri = "/{$s3Bucket}/" . str_replace('%2F', '/', rawurlencode($key));
    $publicUrl = $s3PublicDomain ? rtrim($s3PublicDomain, '/') . '/' . str_replace('%2F', '/', rawurlencode($key)) : $endpoint;
} else {
    $host = "{$s3Bucket}.s3.{$awsRegion}.amazonaws.com";
    $endpoint = "https://{$host}/" . str_replace('%2F', '/', rawurlencode($key));
    $canonicalUri = "/" . str_replace('%2F', '/', rawurlencode($key));
    $publicUrl = $s3PublicDomain ? rtrim($s3PublicDomain, '/') . '/' . str_replace('%2F', '/', rawurlencode($key)) : $endpoint;
}

$amzDate = gmdate('Ymd\THis\Z');
$dateStamp = gmdate('Ymd');
$payloadHash = hash('sha256', $body);

$canonicalHeaders = "host:{$host}\nx-amz-content-sha256:{$payloadHash}\nx-amz-date:{$amzDate}\n";
$signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
$canonicalRequest = "PUT\n{$canonicalUri}\n\n{$canonicalHeaders}\n{$signedHeaders}\n{$payloadHash}";

$algorithm = 'AWS4-HMAC-SHA256';
$credentialScope = "{$dateStamp}/{$awsRegion}/s3/aws4_request";
$stringToSign = "{$algorithm}\n{$amzDate}\n{$credentialScope}\n" . hash('sha256', $canonicalRequest);

$kDate = hash_hmac('sha256', $dateStamp, "AWS4{$awsSecret}", true);
$kRegion = hash_hmac('sha256', $awsRegion, $kDate, true);
$kService = hash_hmac('sha256', 's3', $kRegion, true);
$kSigning = hash_hmac('sha256', 'aws4_request', $kService, true);
$signature = hash_hmac('sha256', $stringToSign, $kSigning);

$authorization = "{$algorithm} Credential={$awsKey}/{$credentialScope}, SignedHeaders={$signedHeaders}, Signature={$signature}";

$ch = curl_init($endpoint);
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, 'PUT');
curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Host: {$host}",
    "Content-Type: {$contentType}",
    "x-amz-date: {$amzDate}",
    "x-amz-content-sha256: {$payloadHash}",
    "Authorization: {$authorization}"
]);

$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode >= 200 && $httpCode < 300) {
    echo json_encode(['ok' => true, 'url' => $publicUrl, 'key' => $key]);
} else {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => "Erro no S3 (HTTP {$httpCode}): {$response}"]);
}
