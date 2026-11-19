<?php
/**
 * Maré Certa — Consolidação Histórica e Retenção Inteligente de Votos de Sargaço
 * Executável via Cron Job diário (CLI) ou chamada HTTP no servidor Hostinger.
 */

require_once __DIR__ . '/config.php';

$cutoffDays = isset($_GET['days']) ? max(1, intval($_GET['days'])) : (isset($argv[1]) ? intval($argv[1]) : 30);
$isDryRun = isset($_GET['dry_run']) || in_array('--dry-run', $argv ?? []);
$cutoffDateStr = date('Y-m-d', strtotime("-{$cutoffDays} days"));

// 1. Busca os dados de mareCerta/sargassumVotes via Firebase REST API
$ch = curl_init(FIREBASE_RTDB_URL . '/mareCerta/sargassumVotes.json');
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 30);
$response = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($httpCode !== 200 || !$response) {
    sendJsonResponse([
        'success' => false,
        'error' => 'Falha ao conectar com o Firebase RTDB',
        'httpCode' => $httpCode
    ], 500);
}

$votesTree = json_decode($response, true) ?: [];

$stats = [
    'totalLocations' => 0,
    'totalDates' => 0,
    'activeDatesPreserved' => 0,
    'datesAlreadyConsolidated' => 0,
    'datesConsolidated' => 0,
    'voterRecordsPurged' => 0,
    'cutoffDateStr' => $cutoffDateStr,
    'dryRun' => $isDryRun
];

$patches = [];

foreach ($votesTree as $locKey => $datesMap) {
    if (!is_array($datesMap)) continue;
    $stats['totalLocations']++;

    foreach ($datesMap as $dateStr => $dateData) {
        if (!is_array($dateData)) continue;
        $stats['totalDates']++;

        // Janela Ativa (<= 30 dias): mantém como está
        if ($dateStr >= $cutoffDateStr) {
            $stats['activeDatesPreserved']++;
            continue;
        }

        // Histórico (> 30 dias)
        $hasVoters = isset($dateData['voters']) && is_array($dateData['voters']) && !empty($dateData['voters']);
        $alreadyDone = (!empty($dateData['isConsolidated']) || !empty($dateData['consolidatedAt'])) && !$hasVoters;

        if ($alreadyDone) {
            $stats['datesAlreadyConsolidated']++;
            continue;
        }

        // Calcula placar agregado
        $agreed = 0;
        $disagreed = 0;
        $votersCount = 0;

        if ($hasVoters) {
            $votersCount = count($dateData['voters']);
            foreach ($dateData['voters'] as $v) {
                $type = is_array($v) ? ($v['type'] ?? '') : $v;
                if ($type === 'agree') $agreed++;
                elseif ($type === 'disagree') $disagreed++;
            }
        } elseif (isset($dateData['agreed']) || isset($dateData['disagreed'])) {
            $agreed = intval($dateData['agreed'] ?? 0);
            $disagreed = intval($dateData['disagreed'] ?? 0);
        }

        $total = $agreed + $disagreed;
        $consensus = $total > 0 ? (int)round(($agreed / $total) * 100) : 0;

        $summary = [
            'agreed' => $agreed,
            'disagreed' => $disagreed,
            'total' => $total,
            'consensus' => $consensus,
            'consolidatedAt' => round(microtime(true) * 1000),
            'isConsolidated' => true,
            'voters' => null // remove a subárvore /voters no Firebase Realtime Database
        ];

        $stats['datesConsolidated']++;
        $stats['voterRecordsPurged'] += $votersCount;

        if (!$isDryRun) {
            $patchUrl = FIREBASE_RTDB_URL . "/mareCerta/sargassumVotes/{$locKey}/{$dateStr}.json";
            $patchCh = curl_init($patchUrl);
            curl_setopt($patchCh, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($patchCh, CURLOPT_CUSTOMREQUEST, 'PATCH');
            curl_setopt($patchCh, CURLOPT_POSTFIELDS, json_encode($summary));
            curl_setopt($patchCh, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
            curl_setopt($patchCh, CURLOPT_TIMEOUT, 15);
            curl_exec($patchCh);
            curl_close($patchCh);
        }
    }
}

sendJsonResponse([
    'success' => true,
    'message' => 'Consolidação de votos de sargaço executada com sucesso.',
    'stats' => $stats
]);
