/**
 * Maré Certa — Tournaments Model
 * Gestão de Torneios Privados entre Amigos / Turmas de Pesca.
 *
 * 🚨 GUARDRAIL JURÍDICO OBRIGATÓRIO:
 * NÃO HÁ SISTEMA DE MENSAGENS, CHAT OU FEED DE CONVERSA INTERNA.
 * Toda a comunicação e resenha dos participantes ocorre estritamente
 * através do link oficial do Grupo de WhatsApp configurado pelo organizador.
 */

export const SCORING_TYPES = {
  WEIGHT: 'weight',       // Maior peso em kg
  LENGTH: 'length',       // Maior comprimento em cm na régua
  QUANTITY: 'quantity'    // Maior quantidade de peças válidas
};

export const TOURNAMENT_STATUS = {
  UPCOMING: 'upcoming',
  ACTIVE: 'active',
  FINISHED: 'finished'
};

/**
 * Validação rigorosa do link de convite do grupo de WhatsApp.
 */
export function validateWhatsAppLink(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  const pattern = /^https:\/\/(chat\.whatsapp\.com\/[A-Za-z0-9_-]+|wa\.me\/[0-9]+|api\.whatsapp\.com\/send\?)/i;
  return pattern.test(trimmed);
}

/**
 * Gera código de entrada único de 6 caracteres (ex: 'PEV492', 'MAR821').
 */
export function generateEntryCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Sem O, I, 0, 1 para evitar confusão
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Validação e criação do registro de Torneio.
 */
export function createTournamentRecord({
  name,
  whatsappLink,
  scoringType = SCORING_TYPES.WEIGHT,
  targetSpecies = 'Todas as Espécies',
  startDate,
  endDate,
  coverPhotoUrl = '',
  description = '',
  isPrivate = true
}, creatorUid, creatorName = 'Organizador') {
  if (!creatorUid) {
    throw new Error('Identificação do organizador é obrigatória.');
  }

  const cleanName = String(name || '').trim();
  if (cleanName.length < 3 || cleanName.length > 80) {
    throw new Error('O nome do torneio deve ter entre 3 e 80 caracteres.');
  }

  const cleanWhatsApp = String(whatsappLink || '').trim();
  if (!validateWhatsAppLink(cleanWhatsApp)) {
    throw new Error('Informe um link válido de Grupo de WhatsApp (ex: https://chat.whatsapp.com/...).');
  }

  const validScoring = Object.values(SCORING_TYPES).includes(scoringType) ? scoringType : SCORING_TYPES.WEIGHT;

  const now = Date.now();
  const startTs = startDate ? new Date(startDate).getTime() : now;
  const endTs = endDate ? new Date(endDate).getTime() : now + (7 * 86400000); // 7 dias padrão

  if (Number.isNaN(startTs) || Number.isNaN(endTs) || endTs <= startTs) {
    throw new Error('A data de término deve ser posterior à data de início do torneio.');
  }

  const id = `tourn_${now}_${Math.random().toString(36).slice(2, 7)}`;
  const entryCode = generateEntryCode();

  let status = TOURNAMENT_STATUS.ACTIVE;
  if (now < startTs) status = TOURNAMENT_STATUS.UPCOMING;
  else if (now > endTs) status = TOURNAMENT_STATUS.FINISHED;

  return {
    id,
    entryCode,
    name: cleanName,
    whatsappLink: cleanWhatsApp,
    scoringType: validScoring,
    targetSpecies: String(targetSpecies || 'Todas as Espécies').trim(),
    description: String(description || '').trim(),
    coverPhotoUrl: coverPhotoUrl || '',
    isPrivate: !!isPrivate,
    creatorUid,
    creatorName,
    createdAt: now,
    startDate: new Date(startTs).toISOString().slice(0, 10),
    endDate: new Date(endTs).toISOString().slice(0, 10),
    startTimestamp: startTs,
    endTimestamp: endTs,
    status,
    participants: {
      [creatorUid]: {
        uid: creatorUid,
        name: creatorName,
        joinedAt: now,
        isCreator: true
      }
    },
    catches: []
  };
}

/**
 * Validação e registro de captura dentro de um torneio.
 */
export function validateTournamentCatch({
  tournament,
  species,
  weight = 0,
  length = 0,
  quantity = 1,
  photoUrl,
  spotName = 'Ponto de Pesca',
  caughtAt = Date.now()
}, uid, userName = 'Pescador') {
  if (!tournament || !tournament.id) {
    throw new Error('Torneio inválido ou não informado.');
  }

  if (tournament.status === TOURNAMENT_STATUS.FINISHED || Date.now() > tournament.endTimestamp) {
    throw new Error('Este torneio já foi encerrado.');
  }

  if (tournament.status === TOURNAMENT_STATUS.UPCOMING || Date.now() < tournament.startTimestamp) {
    throw new Error('Este torneio ainda não começou.');
  }

  if (!uid) {
    throw new Error('Você precisa estar autenticado para enviar uma captura.');
  }

  const cleanSpecies = String(species || '').trim();
  if (cleanSpecies.length < 2) {
    throw new Error('Informe a espécie do peixe capturado.');
  }

  // Se o torneio tiver espécie-alvo específica (diferente de 'Todas')
  if (tournament.targetSpecies && tournament.targetSpecies.toLowerCase() !== 'todas as espécies' && tournament.targetSpecies.toLowerCase() !== 'todas') {
    if (!cleanSpecies.toLowerCase().includes(tournament.targetSpecies.toLowerCase())) {
      throw new Error(`Este torneio aceita apenas capturas da espécie-alvo: ${tournament.targetSpecies}.`);
    }
  }

  const numWeight = Number(weight) || 0;
  const numLength = Number(length) || 0;
  const numQuantity = Number.isInteger(Number(quantity)) && Number(quantity) > 0 ? Number(quantity) : 1;

  if (tournament.scoringType === SCORING_TYPES.WEIGHT && numWeight <= 0) {
    throw new Error('Para a disputa de Maior Peso, informe o peso válido do peixe.');
  }

  if (tournament.scoringType === SCORING_TYPES.LENGTH && numLength <= 0) {
    throw new Error('Para a disputa de Comprimento na Régua, informe a medida em centímetros.');
  }

  if (!photoUrl) {
    throw new Error('A foto do troféu é obrigatória para homologação da captura no torneio.');
  }

  const catchId = `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: catchId,
    tournamentId: tournament.id,
    uid,
    userName,
    species: cleanSpecies,
    weight: numWeight,
    length: numLength,
    quantity: numQuantity,
    photoUrl,
    spotName: String(spotName || 'Local da Pesca').trim(),
    caughtAt: Number(caughtAt) || Date.now(),
    verified: true // Homologado
  };
}

/**
 * Calcula o Leaderboard (Pódio e Classificação) do Torneio.
 * Desempate: quem fisgou o exemplar primeiro (timestamp menor).
 */
export function calculateTournamentLeaderboard(tournament) {
  if (!tournament) return [];
  const catches = Array.isArray(tournament.catches) ? tournament.catches : [];
  const scoring = tournament.scoringType || SCORING_TYPES.WEIGHT;

  // Agrupa capturas por pescador
  const participantsMap = new Map();

  // Inicializa com todos os participantes inscritos
  if (tournament.participants) {
    for (const [pUid, pData] of Object.entries(tournament.participants)) {
      participantsMap.set(pUid, {
        uid: pUid,
        userName: pData.name || 'Pescador',
        score: 0,
        scoreLabel: '0',
        bestCatch: null,
        totalCatches: 0,
        catches: []
      });
    }
  }

  for (const c of catches) {
    if (!participantsMap.has(c.uid)) {
      participantsMap.set(c.uid, {
        uid: c.uid,
        userName: c.userName || 'Pescador',
        score: 0,
        scoreLabel: '0',
        bestCatch: null,
        totalCatches: 0,
        catches: []
      });
    }

    const p = participantsMap.get(c.uid);
    p.catches.push(c);
    p.totalCatches += 1;

    if (scoring === SCORING_TYPES.WEIGHT) {
      if (!p.bestCatch || c.weight > p.bestCatch.weight || (c.weight === p.bestCatch.weight && c.caughtAt < p.bestCatch.caughtAt)) {
        p.bestCatch = c;
        p.score = c.weight;
        p.scoreLabel = `${c.weight.toFixed(2)} kg`;
      }
    } else if (scoring === SCORING_TYPES.LENGTH) {
      if (!p.bestCatch || c.length > p.bestCatch.length || (c.length === p.bestCatch.length && c.caughtAt < p.bestCatch.caughtAt)) {
        p.bestCatch = c;
        p.score = c.length;
        p.scoreLabel = `${c.length.toFixed(1)} cm`;
      }
    } else if (scoring === SCORING_TYPES.QUANTITY) {
      p.score += c.quantity || 1;
      p.scoreLabel = `${p.score} peixes`;
      if (!p.bestCatch || (c.caughtAt < p.bestCatch.caughtAt)) {
        p.bestCatch = c;
      }
    }
  }

  // Ordenação do ranking
  const sorted = Array.from(participantsMap.values()).sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score; // Maior score primeiro
    }
    // Desempate: quem pegou o exemplar primeiro
    const timeA = a.bestCatch ? a.bestCatch.caughtAt : Infinity;
    const timeB = b.bestCatch ? b.bestCatch.caughtAt : Infinity;
    return timeA - timeB;
  });

  return sorted.map((row, index) => {
    const rank = index + 1;
    let podiumBadge = null;
    if (rank === 1 && row.score > 0) podiumBadge = '🥇 Campeão';
    else if (rank === 2 && row.score > 0) podiumBadge = '🥈 Vice-Campeão';
    else if (rank === 3 && row.score > 0) podiumBadge = '🥉 3º Lugar';

    return {
      ...row,
      rank,
      podiumBadge,
      isPodium: rank <= 3 && row.score > 0
    };
  });
}

/**
 * Storage Local de Torneios (compatível com IndexedDB e Memória).
 */
export class TournamentsStorage {
  constructor(customIDB = null) {
    this.idb = customIDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    this._memoryStore = new Map();
  }

  async saveTournament(tournament) {
    this._memoryStore.set(tournament.id, tournament);
    return tournament;
  }

  async getTournament(id) {
    return this._memoryStore.get(id) || null;
  }

  async getTournamentByCode(code) {
    const clean = String(code || '').trim().toUpperCase();
    for (const t of this._memoryStore.values()) {
      if (t.entryCode === clean) return t;
    }
    return null;
  }

  async listTournaments(uid = null) {
    const all = Array.from(this._memoryStore.values());
    if (!uid) return all.sort((a, b) => b.createdAt - a.createdAt);
    return all.filter(t => t.creatorUid === uid || (t.participants && t.participants[uid]))
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  async joinTournament(tournamentIdOrCode, uid, userName = 'Pescador') {
    let t = await this.getTournament(tournamentIdOrCode);
    if (!t) {
      t = await this.getTournamentByCode(tournamentIdOrCode);
    }
    if (!t) throw new Error('Torneio não encontrado com este código.');

    if (!t.participants) t.participants = {};
    t.participants[uid] = {
      uid,
      name: userName,
      joinedAt: Date.now(),
      isCreator: t.creatorUid === uid
    };

    await this.saveTournament(t);
    return t;
  }

  async addCatch(tournamentId, catchRecord) {
    const t = await this.getTournament(tournamentId);
    if (!t) throw new Error('Torneio não encontrado.');

    if (!Array.isArray(t.catches)) t.catches = [];
    t.catches.push(catchRecord);
    await this.saveTournament(t);
    return t;
  }

  async requestJoin(tournamentId, uid, userName = 'Pescador') {
    const t = await this.getTournament(tournamentId);
    if (!t) throw new Error('Torneio não encontrado.');
    if (!Array.isArray(t.pendingRequests)) t.pendingRequests = [];
    
    // Evita duplicatas
    if (!t.pendingRequests.some(r => r.uid === uid)) {
      t.pendingRequests.push({
        uid,
        userName,
        requestedAt: Date.now()
      });
    }
    await this.saveTournament(t);
    return t;
  }

  async approveJoin(tournamentId, uid) {
    const t = await this.getTournament(tournamentId);
    if (!t) throw new Error('Torneio não encontrado.');
    if (!Array.isArray(t.pendingRequests)) t.pendingRequests = [];

    const req = t.pendingRequests.find(r => r.uid === uid);
    t.pendingRequests = t.pendingRequests.filter(r => r.uid !== uid);

    if (!t.participants) t.participants = {};
    t.participants[uid] = {
      uid,
      name: req ? req.userName : 'Pescador',
      joinedAt: Date.now(),
      isCreator: false
    };
    t.participantsCount = Object.keys(t.participants).length;

    await this.saveTournament(t);
    return t;
  }

  async rejectJoin(tournamentId, uid) {
    const t = await this.getTournament(tournamentId);
    if (!t) throw new Error('Torneio não encontrado.');
    if (!Array.isArray(t.pendingRequests)) t.pendingRequests = [];
    t.pendingRequests = t.pendingRequests.filter(r => r.uid !== uid);
    await this.saveTournament(t);
    return t;
  }

  async auditCatch(tournamentId, catchId, isApproved = true) {
    const t = await this.getTournament(tournamentId);
    if (!t) throw new Error('Torneio não encontrado.');
    if (!Array.isArray(t.catches)) t.catches = [];

    const item = t.catches.find(c => c.id === catchId);
    if (item) {
      item.status = isApproved ? 'approved' : 'rejected';
      item.auditedAt = Date.now();
    }
    await this.saveTournament(t);
    return t;
  }
}
