/**
 * Maré Certa — Retenção Inteligente e Consolidação Histórica dos Votos de Sargaço
 * Firebase Realtime Database: mareCerta/sargassumVotes
 *
 * Estratégia de Retenção:
 * 1. Janela Ativa (últimos 30 dias): Mantém nó completo (/voters/{voterId} com type, uid, displayName, votedAt).
 * 2. Histórico Consolidado (> 30 dias):
 *    - Calcula o placar final agregado: agreed, disagreed, total, consensus (%) e consolidatedAt.
 *    - Salva na raiz da data correspondente: mareCerta/sargassumVotes/{locKey}/{dateStr}.
 *    - Remove a subárvore /voters (libera armazenamento e preserva privacidade LGPD).
 * 3. Idempotência: execuções repetidas não alteram registros já consolidados nem corrompem dados.
 */

export const DEFAULT_FIREBASE_RTDB_URL = 'https://teste-b81e2-default-rtdb.firebaseio.com';
export const DEFAULT_CUTOFF_DAYS = 30;

/** Formata data para YYYY-MM-DD em UTC ou fuso padrão */
export function formatDateISO(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

/** Retorna a data limite (YYYY-MM-DD) antes da qual os dados devem ser consolidados */
export function getCutoffDateStr(now = Date.now(), cutoffDays = DEFAULT_CUTOFF_DAYS) {
  const nowTs = typeof now === 'number' ? now : new Date(now).getTime();
  const cutoffTs = nowTs - (cutoffDays * 24 * 60 * 60 * 1000);
  return formatDateISO(cutoffTs);
}

/** Verifica se a data é anterior ao corte (> cutoffDays dias de idade) */
export function isDateEligibleForConsolidation(dateStr, cutoffDateStr) {
  if (!dateStr || !cutoffDateStr) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  return dateStr < cutoffDateStr;
}

/**
 * Calcula o resumo consolidado a partir do mapa de votantes
 * Suporta formatos: { voterId: { type: 'agree' } } ou { voterId: 'agree' }
 */
export function computeSargassumConsolidation(votersMap = {}, existingData = {}, nowTs = Date.now()) {
  let agreed = 0;
  let disagreed = 0;

  if (votersMap && typeof votersMap === 'object') {
    for (const v of Object.values(votersMap)) {
      const type = typeof v === 'object' && v !== null ? v?.type : v;
      if (type === 'agree') agreed++;
      else if (type === 'disagree') disagreed++;
    }
  }

  // Se não havia nó voters mas já existiam contadores parciais
  if (agreed === 0 && disagreed === 0 && (existingData.agreed || existingData.disagreed)) {
    agreed = Number(existingData.agreed) || 0;
    disagreed = Number(existingData.disagreed) || 0;
  }

  const total = agreed + disagreed;
  const consensus = total > 0 ? Math.round((agreed / total) * 100) : 0;

  return {
    agreed,
    disagreed,
    total,
    consensus,
    consolidatedAt: existingData.consolidatedAt || nowTs,
    isConsolidated: true
  };
}

/**
 * Processa uma árvore em memória de votos de sargaço.
 * Função pura e idempotente — ideal para testes unitários ou pipelines offline.
 */
export function consolidateSargassumVotesTree(votesTree = {}, options = {}) {
  const now = options.now || Date.now();
  const cutoffDays = options.cutoffDays ?? DEFAULT_CUTOFF_DAYS;
  const cutoffDateStr = getCutoffDateStr(now, cutoffDays);
  const targetLocation = options.locationKey || null;

  const resultTree = {};
  const stats = {
    totalLocations: 0,
    totalDates: 0,
    activeDatesPreserved: 0,
    datesConsolidated: 0,
    datesAlreadyConsolidated: 0,
    voterRecordsPurged: 0,
    cutoffDateStr
  };

  if (!votesTree || typeof votesTree !== 'object') {
    return { resultTree, stats, patches: [] };
  }

  const patches = [];

  for (const [locKey, datesMap] of Object.entries(votesTree)) {
    if (targetLocation && locKey !== targetLocation) {
      resultTree[locKey] = datesMap;
      continue;
    }

    stats.totalLocations++;
    resultTree[locKey] = {};

    if (!datesMap || typeof datesMap !== 'object') continue;

    for (const [dateStr, dateData] of Object.entries(datesMap)) {
      stats.totalDates++;
      const isOld = isDateEligibleForConsolidation(dateStr, cutoffDateStr);

      if (!isOld) {
        // Janela Ativa (<= 30 dias): Mantém nó completo e intocado
        resultTree[locKey][dateStr] = dateData;
        stats.activeDatesPreserved++;
        continue;
      }

      // Histórico (> 30 dias)
      const hasVoters = dateData?.voters && typeof dateData.voters === 'object' && Object.keys(dateData.voters).length > 0;
      const isAlreadyConsolidated = (dateData?.isConsolidated || dateData?.consolidatedAt) && !hasVoters;

      if (isAlreadyConsolidated) {
        // Já consolidado e sem voters individuais: preserva inalterado (idempotência)
        resultTree[locKey][dateStr] = dateData;
        stats.datesAlreadyConsolidated++;
        continue;
      }

      // Realiza consolidação
      const votersCount = hasVoters ? Object.keys(dateData.voters).length : 0;
      const summary = computeSargassumConsolidation(dateData?.voters, dateData, now);

      resultTree[locKey][dateStr] = {
        ...summary
      };

      stats.datesConsolidated++;
      stats.voterRecordsPurged += votersCount;

      patches.push({
        locKey,
        dateStr,
        summary,
        votersPurgedCount: votersCount,
        path: `mareCerta/sargassumVotes/${locKey}/${dateStr}`
      });
    }
  }

  return { resultTree, stats, patches };
}

/**
 * Conecta ao Firebase Realtime Database via REST API e executa a consolidação.
 */
export async function consolidateSargassumVotesRemote(options = {}) {
  const rtdbUrl = (options.rtdbUrl || process.env.FIREBASE_RTDB_URL || DEFAULT_FIREBASE_RTDB_URL).replace(/\/+$/, '');
  const now = options.now || Date.now();
  const cutoffDays = options.cutoffDays ?? DEFAULT_CUTOFF_DAYS;
  const dryRun = Boolean(options.dryRun);
  const locationKey = options.locationKey || null;
  const customFetch = options.fetchFn || globalThis.fetch;

  if (typeof customFetch !== 'function') {
    throw new Error('Nenhuma função fetch disponível para consultar o Firebase RTDB.');
  }

  const endpoint = `${rtdbUrl}/mareCerta/sargassumVotes.json`;
  const getRes = await customFetch(endpoint, {
    method: 'GET',
    headers: { 'Accept': 'application/json' }
  });

  if (!getRes.ok) {
    throw new Error(`Falha ao ler mareCerta/sargassumVotes do Firebase: HTTP ${getRes.status}`);
  }

  const votesTree = await getRes.json() || {};
  const { stats, patches } = consolidateSargassumVotesTree(votesTree, {
    now,
    cutoffDays,
    locationKey
  });

  if (dryRun || patches.length === 0) {
    return { success: true, dryRun, stats, patchesApplied: 0, patches };
  }

  // Aplica as atualizações no Firebase RTDB via PATCH atômico por data consolidada
  let appliedCount = 0;
  for (const patch of patches) {
    const patchUrl = `${rtdbUrl}/mareCerta/sargassumVotes/${patch.locKey}/${patch.dateStr}.json`;
    const payload = {
      agreed: patch.summary.agreed,
      disagreed: patch.summary.disagreed,
      total: patch.summary.total,
      consensus: patch.summary.consensus,
      consolidatedAt: patch.summary.consolidatedAt,
      isConsolidated: true,
      voters: null // remove a subárvore /voters no Firebase Realtime Database
    };

    const patchRes = await customFetch(patchUrl, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (patchRes.ok) {
      appliedCount++;
    } else {
      console.warn(`[Aviso] Falha ao consolidar ${patch.locKey}/${patch.dateStr}: HTTP ${patchRes.status}`);
    }
  }

  return {
    success: true,
    dryRun: false,
    stats,
    patchesApplied: appliedCount,
    patches
  };
}

// Execução direta via CLI
if (process.argv[1] && process.argv[1].endsWith('consolidate-sargassum-votes.mjs')) {
  const isDryRun = process.argv.includes('--dry-run');
  const daysArg = process.argv.find(a => a.startsWith('--days='));
  const locArg = process.argv.find(a => a.startsWith('--location=') || a.startsWith('--loc='));

  const cutoffDays = daysArg ? parseInt(daysArg.split('=')[1], 10) : DEFAULT_CUTOFF_DAYS;
  const locationKey = locArg ? locArg.split('=')[1] : null;

  console.log('🌿 [Maré Certa] Iniciando rotina de consolidação histórica de votos de sargaço...');
  console.log(`- Janela Ativa: últimos ${cutoffDays} dias (dados detalhados mantidos)`);
  console.log(`- Histórico Consolidado: datas anteriores a ${getCutoffDateStr(Date.now(), cutoffDays)}`);
  console.log(`- Modo: ${isDryRun ? '🔍 SIMULAÇÃO (DRY RUN)' : '⚡ GRAVAÇÃO REAL NO FIREBASE'}`);
  if (locationKey) console.log(`- Localidade alvo: ${locationKey}`);

  consolidateSargassumVotesRemote({
    cutoffDays,
    dryRun: isDryRun,
    locationKey
  }).then(result => {
    console.log('\n✅ Consolidação concluída com sucesso:');
    console.log(`- Total de localidades analisadas: ${result.stats.totalLocations}`);
    console.log(`- Total de datas avaliadas: ${result.stats.totalDates}`);
    console.log(`- Datas ativas preservadas (últimos ${cutoffDays}d): ${result.stats.activeDatesPreserved}`);
    console.log(`- Datas históricas já consolidadas: ${result.stats.datesAlreadyConsolidated}`);
    console.log(`- Novas datas consolidadas: ${result.stats.datesConsolidated}`);
    console.log(`- Registros de votantes individuais expurgados: ${result.stats.voterRecordsPurged}`);
    if (!result.dryRun) {
      console.log(`- Patches aplicados no Firebase: ${result.patchesApplied}`);
    }
  }).catch(err => {
    console.error('❌ Erro durante a consolidação de votos de sargaço:', err);
    process.exit(1);
  });
}
