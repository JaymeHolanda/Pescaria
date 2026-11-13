/**
 * Regras de Domínio Esportivo e Pontuação de Torneios de Pesca — Maré Certa
 * Visão de campo e arbitragem: pesca esportiva, surfcasting e embarcada.
 *
 * 🚨 GUARDRAIL JURÍDICO OBRIGATÓRIO:
 * NÃO HÁ CHAT INTERNO NEM MENSAGERIA. Toda comunicação e resenha
 * ocorrem exclusivamente no Grupo de WhatsApp da turma via link externo oficial.
 */

/**
 * Modos de disputa esportiva de torneios de pesca.
 */
export const TOURNAMENT_SCORING_MODES = {
  length: {
    id: 'length',
    name: 'Maior Comprimento (Régua)',
    shortName: 'Comprimento (cm)',
    unit: 'cm',
    icon: '📏',
    description: 'Vence o peixe de maior comprimento medido na régua ou fita métrica oficial. Padrão ouro da pesca esportiva e Pesque & Solte.'
  },
  weight: {
    id: 'weight',
    name: 'Maior Peso (Balança)',
    shortName: 'Peso (kg)',
    unit: 'kg',
    icon: '⚖️',
    description: 'Vence o exemplar de maior peso comprovado com visor da balança digital nítido na foto da captura.'
  },
  species_target: {
    id: 'species_target',
    name: 'Espécie-Alvo (Troféu)',
    shortName: 'Espécie Específica',
    unit: 'cm/kg',
    icon: '🎯',
    description: 'Disputa focada em uma única espécie nobre (ex: Robalo, Pampo ou Corvina). Apenas capturas da espécie contam para o pódio.'
  },
  quantity: {
    id: 'quantity',
    name: 'Maior Quantidade (Peças)',
    shortName: 'Total de Peças',
    unit: 'peças',
    icon: '🐟',
    description: 'Vence o pescador que registrar o maior número de capturas válidas durante o período oficial da disputa.'
  }
};

/**
 * Pódios e medalhas oficiais.
 */
export const PODIUM_MEDALS = {
  1: { rank: 1, label: 'Campeão', medal: '🥇', title: 'Ouro', badgeClass: 'podium-gold' },
  2: { rank: 2, label: 'Vice-Campeão', medal: '🥈', title: 'Prata', badgeClass: 'podium-silver' },
  3: { rank: 3, label: '3º Colocado', medal: '🥉', title: 'Bronze', badgeClass: 'podium-bronze' }
};

/**
 * Valida o link do grupo de WhatsApp para garantir conformidade e segurança jurídica.
 * @param {string} url
 * @returns {{ isValid: boolean, cleanUrl: string, error?: string }}
 */
export function validateWhatsAppGroupLink(url = '') {
  if (!url || typeof url !== 'string') {
    return { isValid: false, cleanUrl: '', error: 'O link do grupo do WhatsApp é obrigatório para a resenha da turma.' };
  }

  const trimmed = url.trim();
  const whatsappPattern = /^https?:\/\/(chat\.whatsapp\.com|wa\.me)\/[a-zA-Z0-9_-]+(\?.*)?$/i;

  if (!whatsappPattern.test(trimmed)) {
    return {
      isValid: false,
      cleanUrl: trimmed,
      error: 'Link inválido. Deve ser um link de convite oficial do WhatsApp (ex: https://chat.whatsapp.com/...)'
    };
  }

  return { isValid: true, cleanUrl: trimmed };
}

/**
 * Valida se uma captura atende aos critérios esportivos do torneio.
 * @param {Object} catchData - Dados da captura enviada
 * @param {Object} tournament - Configurações do torneio
 * @returns {{ isValid: boolean, scoreValue: number, errors: string[] }}
 */
export function validateTournamentCatch(catchData = {}, tournament = {}) {
  const errors = [];
  const scoringMode = tournament.scoringType || 'length';

  // 1. Validação de foto obrigatória
  if (!catchData.photoUrl && !catchData.photoBlob) {
    errors.push('A foto de comprovação do peixe é obrigatória para validação do árbitro.');
  }

  // 2. Validação da janela temporal do torneio
  const catchTimestamp = catchData.timestamp ? new Date(catchData.timestamp).getTime() : Date.now();
  const startTimestamp = tournament.startDate ? new Date(tournament.startDate).getTime() : null;
  const endTimestamp = tournament.endDate ? new Date(tournament.endDate).getTime() : null;

  if (startTimestamp && catchTimestamp < startTimestamp) {
    errors.push('A captura foi realizada antes do início oficial do torneio.');
  }
  if (endTimestamp && catchTimestamp > endTimestamp) {
    errors.push('A captura foi realizada após o encerramento do torneio.');
  }

  // 3. Validação de espécie-alvo (se aplicável)
  if (scoringMode === 'species_target' || tournament.targetSpecies) {
    const target = String(tournament.targetSpecies || '').toLowerCase().trim();
    const species = String(catchData.species || '').toLowerCase().trim();
    if (target && !species.includes(target) && !target.includes(species)) {
      errors.push(`Apenas capturas de "${tournament.targetSpecies}" são válidas neste torneio.`);
    }
  }

  // 4. Cálculo do valor da pontuação conforme a modalidade
  let scoreValue = 0;
  if (scoringMode === 'length') {
    scoreValue = Number(catchData.lengthCm) || 0;
    if (scoreValue <= 0) {
      errors.push('O comprimento em centímetros (cm) na régua é obrigatório para esta modalidade.');
    }
  } else if (scoringMode === 'weight') {
    scoreValue = Number(catchData.weightKg) || 0;
    if (scoreValue <= 0) {
      errors.push('O peso em quilogramas (kg) na balança é obrigatório para esta modalidade.');
    }
  } else if (scoringMode === 'species_target') {
    // Na espécie alvo, pode pontuar por comprimento ou peso
    scoreValue = Number(catchData.lengthCm) || Number(catchData.weightKg) || 1;
  } else if (scoringMode === 'quantity') {
    scoreValue = 1;
  }

  return {
    isValid: errors.length === 0,
    scoreValue,
    errors
  };
}

/**
 * Processa a lista de capturas e participantes e calcula a classificação oficial (Leaderboard).
 *
 * Critério de desempate oficial da pesca:
 * Em caso de empate na pontuação máxima, vence quem fisgou PRIMEIRO (menor timestamp da captura).
 *
 * @param {Array<Object>} catches - Capturas enviadas
 * @param {Object} tournament - Configurações do torneio
 * @param {Array<Object>} [participants] - Participantes inscritos
 * @returns {Array<Object>} Leaderboard ordenado com pódio e detalhes
 */
export function calculateTournamentLeaderboard(catches = [], tournament = {}, participants = []) {
  const scoringMode = tournament.scoringType || 'length';

  // Mapa de pontuação por pescador
  const userMap = new Map();

  // Inicializar participantes inscritos (mesmo sem captura)
  participants.forEach(p => {
    const uid = p.uid || p.userId || p.name;
    userMap.set(uid, {
      userId: uid,
      userName: p.userName || p.name || 'Pescador',
      userPhoto: p.userPhoto || '',
      totalScore: 0,
      bestCatch: null,
      validCatchesCount: 0,
      earliestBestCatchTime: Infinity
    });
  });

  // Processar capturas válidas
  catches.forEach(c => {
    const validation = validateTournamentCatch(c, tournament);
    if (!validation.isValid) return;

    const uid = c.userId || c.userName || 'anônimo';
    if (!userMap.has(uid)) {
      userMap.set(uid, {
        userId: uid,
        userName: c.userName || 'Pescador',
        userPhoto: c.userPhoto || '',
        totalScore: 0,
        bestCatch: null,
        validCatchesCount: 0,
        earliestBestCatchTime: Infinity
      });
    }

    const entry = userMap.get(uid);
    entry.validCatchesCount += 1;
    const catchTime = c.timestamp ? new Date(c.timestamp).getTime() : 0;

    if (scoringMode === 'quantity') {
      entry.totalScore += 1;
      if (catchTime < entry.earliestBestCatchTime) {
        entry.earliestBestCatchTime = catchTime;
        entry.bestCatch = c;
      }
    } else {
      // Maior peixe (comprimento, peso ou espécie-alvo)
      if (validation.scoreValue > entry.totalScore) {
        entry.totalScore = validation.scoreValue;
        entry.bestCatch = c;
        entry.earliestBestCatchTime = catchTime;
      } else if (validation.scoreValue === entry.totalScore && catchTime < entry.earliestBestCatchTime) {
        // Empate no peixe próprio: mantém o primeiro registrado
        entry.earliestBestCatchTime = catchTime;
      }
    }
  });

  // Converter para array e ordenar pelo critério oficial
  const sorted = Array.from(userMap.values()).sort((a, b) => {
    // 1º Critério: Maior Pontuação
    if (b.totalScore !== a.totalScore) {
      return b.totalScore - a.totalScore;
    }
    // 2º Critério de Desempate: Quem capturou primeiro
    const timeDiff = a.earliestBestCatchTime - b.earliestBestCatchTime;
    if (Number.isFinite(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    // 3º Critério: Ordem alfabética determinística para evitar NaN
    return (a.fisherName || '').localeCompare(b.fisherName || '', 'pt-BR');
  });

  // Atribuir colocações e medalhas de pódio
  return sorted.map((entry, index) => {
    const rank = index + 1;
    const podiumInfo = PODIUM_MEDALS[rank] || null;

    return {
      rank,
      isPodium: rank <= 3 && entry.totalScore > 0,
      medal: podiumInfo && entry.totalScore > 0 ? podiumInfo.medal : `#${rank}`,
      medalTitle: podiumInfo && entry.totalScore > 0 ? podiumInfo.title : `${rank}º Lugar`,
      badgeClass: podiumInfo && entry.totalScore > 0 ? podiumInfo.badgeClass : 'podium-standard',
      userId: entry.userId,
      userName: entry.userName,
      userPhoto: entry.userPhoto,
      totalScore: entry.totalScore,
      unit: TOURNAMENT_SCORING_MODES[scoringMode]?.unit || '',
      validCatchesCount: entry.validCatchesCount,
      bestCatch: entry.bestCatch
    };
  });
}
