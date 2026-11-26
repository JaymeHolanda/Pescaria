/**
 * tournaments-view.js · Maré Certa PRO
 * Interface visual da aba "Torneios Privados entre Seguidores/Amigos".
 * 
 * 🚨 GUARDRAIL JURÍDICO OBRIGATÓRIO:
 * NÃO HÁ CHAT NEM MENSAGERIA INTERNA NA APLICAÇÃO.
 * Toda a resenha e interação social acontecem exclusivamente no Grupo do WhatsApp
 * dos organizadores através de links diretos verificados.
 * 
 * Funcionalidades Visuais:
 * 1. Feed de torneios ativos, em breve e encerrados com foto de capa e regras.
 * 2. Botão oficial do WhatsApp destacado ("💬 Grupo do WhatsApp").
 * 3. Pódio visual Top 3 (🥇 Ouro, 🥈 Prata, 🥉 Bronze) com fotos dos troféus validados.
 * 4. Tabela de classificação com ordenação por critério esportivo e desempate.
 * 5. Modal de criação de torneio com link do grupo de WhatsApp e regras.
 * 6. Modal de envio de captura com foto na régua/balança para auditoria.
 */

/**
 * Converte URLs do Cloudflare R2 ou AWS S3 para a rota de visualização correta
 * Suporta data:, blob:, links do CDN do R2 (.r2.dev) e rota autenticada /api/s3/image
 */
export function resolveTournamentPhoto(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return './assets/peixe-teste.jpg';
  if (photoUrl.startsWith('data:') || photoUrl.startsWith('blob:') || photoUrl.startsWith('/api/s3/image') || photoUrl.startsWith('./') || photoUrl.startsWith('/')) {
    return photoUrl;
  }
  if (photoUrl.includes('r2.dev') || photoUrl.includes('pub-')) {
    return photoUrl;
  }
  if (photoUrl.startsWith('users/') || photoUrl.startsWith('trophies/') || photoUrl.startsWith('tournaments/')) {
    return `/api/s3/image?key=${encodeURIComponent(photoUrl)}`;
  }
  if (photoUrl.includes('.amazonaws.com/') || photoUrl.includes('cloudflarestorage.com/')) {
    try {
      const parsed = new URL(photoUrl);
      const key = parsed.pathname.replace(/^\/+/, '');
      if (key) return `/api/s3/image?key=${encodeURIComponent(key)}`;
    } catch {
      return photoUrl;
    }
  }
  return photoUrl;
}

/**
 * Renderiza um card de resumo de torneio para o feed da aba
 * @param {Object} tournament - Dados do torneio
 * @param {Object} [options] - Opções de renderização
 * @returns {string} HTML do card
 */
export function renderTournamentCard(tournament = {}, options = {}) {
  const isPro = options.isPro !== false;
  const currentUid = options.currentUid || '';
  const {
    id = 'tourn-' + Math.random().toString(36).substring(2, 8),
    name = 'Torneio Amador de Pesca',
    coverPhotoUrl = '',
    whatsappLink = '',
    location = 'Cabedelo · PB',
    scoringType = 'weight', // 'weight' | 'length' | 'quantity' | 'target_species'
    targetSpecies = 'Geral',
    startDate = new Date().toISOString(),
    endDate = new Date(Date.now() + 86400000 * 3).toISOString(),
    participantsCount = 0,
    catchesCount = 0,
    status = 'active', // 'upcoming' | 'active' | 'finished'
    creatorName = 'Organizador',
    creatorUid = '',
    requiresApproval = false,
    participants = {},
    pendingRequests = [],
    leaderboard = []
  } = tournament;

  const isClosed = tournament.accessMode ? tournament.accessMode === 'closed' : Boolean(requiresApproval);
  const isOpen = !isClosed;
  const isCreator = Boolean(
    (currentUid && creatorUid && creatorUid === currentUid) ||
    (options.userName && creatorName === options.userName)
  );
  const isParticipant = Boolean(
    isCreator || 
    (currentUid && participants && participants[currentUid]) ||
    (!currentUid && !isClosed)
  );
  const isPending = Boolean(
    currentUid && 
    Array.isArray(pendingRequests) && 
    pendingRequests.some(r => r.uid === currentUid)
  );

  const statusMap = {
    active: { label: 'AO VIVO', class: 'status-active' },
    upcoming: { label: 'EM BREVE', class: 'status-upcoming' },
    finished: { label: 'ENCERRADO', class: 'status-finished' }
  };

  const scoringLabels = {
    weight: '⚖️ Maior Peso (kg)',
    length: '📏 Maior Comprimento (cm na régua)',
    quantity: '🔢 Maior Quantidade de Peixes',
    target_species: `🎯 Espécie-Alvo: ${targetSpecies}`
  };

  const scoringLabel = scoringLabels[scoringType] || scoringLabels.weight;
  const shortScoringLabel = scoringType === 'length' 
    ? '📏 Régua (cm)' 
    : (scoringType === 'weight' 
      ? '⚖️ Peso (kg)' 
      : (scoringType === 'quantity' ? '🔢 Quantidade' : '🎯 Espécie-Alvo'));
  const periodText = formatTournamentDates(startDate, endDate);

  // Cálculo da contagem regressiva e status real (evita mostrar ENCERRADO + AO VIVO juntos)
  let countdownText = 'Ao Vivo';
  let effectiveStatus = status || 'active';
  try {
    const endTs = typeof tournament.endTimestamp === 'number'
      ? tournament.endTimestamp
      : (endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate).trim())
        ? new Date(`${String(endDate).trim()}T23:59:59.999`).getTime()
        : new Date(endDate).getTime());
    const diffMs = endTs - Date.now();
    if (effectiveStatus === 'finished' || (Number.isFinite(diffMs) && diffMs <= 0)) {
      effectiveStatus = 'finished';
      const purgeDaysLeft = Number.isFinite(diffMs)
        ? Math.max(0, Math.ceil((endTs + (7 * 86400000) - Date.now()) / 86400000))
        : 7;
      countdownText = purgeDaysLeft > 0 ? `Remove em ${purgeDaysLeft}d` : 'Expirando';
    } else if (Number.isFinite(diffMs) && diffMs > 0) {
      const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      countdownText = days === 1 ? 'Último Dia!' : `Faltam ${days} Dias`;
    }
  } catch {
    countdownText = effectiveStatus === 'finished' ? 'Encerrado' : 'Ao Vivo';
  }

  const statusBadge = statusMap[effectiveStatus] || statusMap.active;

  // Identificação do Líder Atual da Disputa
  const leader = (Array.isArray(leaderboard) && leaderboard.length > 0)
    ? leaderboard[0]
    : (tournament.leader || null);

  const leaderScoreText = leader
    ? (leader.scoreFormatted || formatTournamentScore(leader.score, scoringType))
    : '';

  return `
    <article class="tournament-card tournament-card-arena ${statusBadge.class}" data-tournament-id="${escapeHtml(id)}">
      <!-- 1. Barra Superior Arena: Contagem Regressiva e Status -->
      <div class="tournament-arena-topbar">
        <span class="arena-countdown">⚡ ${escapeHtml(countdownText)}</span>
        <span class="arena-status-pill ${statusBadge.class}">${statusBadge.label}</span>
      </div>

      <!-- 2. Capa do Torneio com Localização Fixada -->
      <div class="tournament-card-cover arena-cover">
        ${coverPhotoUrl ? `
          <img src="${escapeHtml(coverPhotoUrl)}" alt="${escapeHtml(name)}" class="tournament-cover-img" loading="lazy" />
        ` : `
          <div class="tournament-cover-fallback">
            <span class="fallback-icon">🏆</span>
          </div>
        `}
        <div class="arena-cover-overlay"></div>
        <span class="tournament-arena-location-tag">📍 ${escapeHtml(location || 'Litoral Geral')}</span>
        <span class="tournament-arena-mode-tag ${isClosed ? 'tag-closed' : 'tag-open'}">${isClosed ? '🔒 Grupo Fechado' : '🌐 Grupo Aberto'}</span>
      </div>

      <!-- 3. Conteúdo Principal do Card -->
      <div class="tournament-card-content arena-content">
        <header class="tournament-card-header">
          <h3 class="tournament-title arena-title">${escapeHtml(name)}</h3>
          <div class="arena-header-sub">
            <small class="tournament-creator">Organizado por: <b>${escapeHtml(creatorName)}</b></small>
            ${isPro ? `
              <span class="tournament-dates arena-dates-text">📅 ${escapeHtml(periodText)}</span>
            ` : `
              <span class="tournament-dates is-pro-locked" data-pro-action="torneios" title="Datas completas exclusivas para membros PRO">🔒 Datas no PRO</span>
            `}
          </div>
        </header>

        <!-- 4. Spotlight do Líder Atual (Gamificação & Competição) -->
        ${leader ? `
          <div class="tournament-arena-leader-spotlight">
            <div class="leader-spotlight-left">
              <span class="leader-medal">🥇</span>
              <div class="leader-info">
                <span class="leader-badge-title">1º Lugar Atual</span>
                <strong class="leader-fisher-name fisher-profile-trigger" data-fisher-profile-uid="${escapeHtml(leader.fisherUid || '')}" data-fisher-name="${escapeHtml(leader.fisherName || 'Líder')}" style="cursor:pointer;" title="Ver perfil de ${escapeHtml(leader.fisherName || 'Líder')}">
                  ${escapeHtml(leader.fisherName || 'Líder')}
                </strong>
              </div>
            </div>
            <div class="leader-spotlight-right">
              <span class="leader-score-val">${escapeHtml(leaderScoreText)}</span>
            </div>
          </div>
        ` : `
          <div class="tournament-arena-leader-spotlight is-open">
            <div class="leader-spotlight-left">
              <span class="leader-medal">🥇</span>
              <div class="leader-info">
                <span class="leader-badge-title">1º Lugar em Aberto</span>
                <strong class="leader-fisher-name">Envie seu peixe e assuma a ponta!</strong>
              </div>
            </div>
            <div class="leader-spotlight-right">
              <span class="leader-action-hint">Disputa Aberta</span>
            </div>
          </div>
        `}

        <!-- 5. Grid de Regras e Participantes (Sem quebra indevida) -->
        <div class="tournament-arena-specs-grid">
          <div class="spec-cell" title="${escapeHtml(scoringLabel)}">
            <span class="spec-lbl">Regra:</span>
            <strong class="spec-val">
              ${escapeHtml(shortScoringLabel)}
              <span class="sr-only" style="display:none;">${escapeHtml(scoringLabel)}</span>
            </strong>
          </div>
          <div class="spec-cell">
            <span class="spec-lbl">Inscritos:</span>
            <strong class="spec-val"><b>${Number(participantsCount)}</b> ${Number(participantsCount) === 1 ? 'pescador' : 'pescadores'}</strong>
          </div>
        </div>

        <!-- 6. Ações Ergonômicas do Card -->
        <footer class="tournament-card-actions arena-actions">
          ${isClosed ? (
            !isParticipant ? (
              isPending ? `
                <button type="button" class="btn-arena-ranking btn-pending-entry" disabled title="Sua solicitação está em análise pelo organizador">
                  <span>⏳ Solicitação Enviada (Aguardando)</span>
                </button>
              ` : (
                isPro ? `
                  <button type="button" class="btn-arena-ranking btn-request-entry" data-action="request-join-tournament" data-id="${escapeHtml(id)}" title="Solicitar entrada para o organizador">
                    <span>🔒 Solicitar Participação</span>
                  </button>
                ` : `
                  <button type="button" class="btn-arena-ranking is-pro-locked" data-pro-action="torneio_ranking" title="Exclusivo para membros PRO">
                    <span>🔒 Solicitar Participação (PRO)</span>
                  </button>
                `
              )
            ) : `
              ${isPro ? `
                <button type="button" class="btn-arena-ranking" data-action="view-tournament" data-id="${escapeHtml(id)}">
                  <span>🏆 Ver Tabela & Disputa</span>
                </button>
              ` : `
                <button type="button" class="btn-arena-ranking is-pro-locked" data-pro-action="torneio_ranking">
                  <span>🔒 Ver Tabela & Disputa (PRO)</span>
                </button>
              `}

              ${whatsappLink ? (
                isPro ? `
                  <a 
                    href="${escapeHtml(whatsappLink)}" 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    class="btn-whatsapp-tournament arena-whatsapp-link" 
                    title="Entrar no Grupo do WhatsApp oficial da turma"
                  >
                    <span class="wa-icon">💬</span>
                    <span>Entrar no Grupo do WhatsApp</span>
                  </a>
                ` : `
                  <button 
                    type="button" 
                    class="btn-whatsapp-tournament arena-whatsapp-link is-pro-locked" 
                    data-pro-action="torneios"
                    title="Grupo do WhatsApp exclusivo para assinantes Maré Certa PRO"
                  >
                    <span class="wa-icon">🔒</span>
                    <span>Entrar no Grupo do WhatsApp (PRO)</span>
                  </button>
                `
              ) : ''}
            `
          ) : (
            // Grupo Aberto: qualquer um pode entrar ou sair
            !isParticipant ? `
              ${isPro ? `
                <button type="button" class="btn-arena-ranking btn-join-open" data-action="join-open-tournament" data-id="${escapeHtml(id)}" title="Entrar no torneio aberto imediatamente">
                  <span>🎣 Entrar no Torneio</span>
                </button>
              ` : `
                <button type="button" class="btn-arena-ranking is-pro-locked" data-pro-action="torneios">
                  <span>🔒 Entrar no Torneio (PRO)</span>
                </button>
              `}

              <button type="button" class="arena-whatsapp-link btn-preview-table ${!isPro ? 'is-pro-locked' : ''}" ${isPro ? `data-action="view-tournament" data-id="${escapeHtml(id)}"` : 'data-pro-action="torneio_ranking"'} title="Ver tabela do torneio">
                <span>🏆 Ver Tabela & Disputa</span>
              </button>
            ` : `
              ${isPro ? `
                <button type="button" class="btn-arena-ranking" data-action="view-tournament" data-id="${escapeHtml(id)}">
                  <span>🏆 Ver Tabela & Disputa</span>
                </button>
              ` : `
                <button type="button" class="btn-arena-ranking is-pro-locked" data-pro-action="torneio_ranking">
                  <span>🔒 Ver Tabela & Disputa (PRO)</span>
                </button>
              `}

              ${whatsappLink ? (
                isPro ? `
                  <a 
                    href="${escapeHtml(whatsappLink)}" 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    class="btn-whatsapp-tournament arena-whatsapp-link" 
                    title="Entrar no Grupo do WhatsApp oficial da turma"
                  >
                    <span class="wa-icon">💬</span>
                    <span>Entrar no Grupo do WhatsApp</span>
                  </a>
                ` : `
                  <button 
                    type="button" 
                    class="btn-whatsapp-tournament arena-whatsapp-link is-pro-locked" 
                    data-pro-action="torneios"
                    title="Grupo do WhatsApp exclusivo para assinantes Maré Certa PRO"
                  >
                    <span class="wa-icon">🔒</span>
                    <span>Entrar no Grupo do WhatsApp (PRO)</span>
                  </button>
                `
              ) : ''}

              ${!isCreator ? `
                <button type="button" class="btn-leave-tournament" data-action="leave-tournament" data-id="${escapeHtml(id)}" title="Sair deste torneio aberto">
                  <span>🚪 Sair do Torneio</span>
                </button>
              ` : ''}
            `
          )}
        </footer>
      </div>
    </article>
  `;
}

/**
 * Renderiza um slot mockado em aberto no pódio do torneio (pronto para preencher)
 */
function renderPodiumEmptySlotCard(position, medalIcon) {
  const slotTitle = position === 1 ? 'Liderança Aberta' : `${position}º Lugar em Disputa`;
  const slotHint = position === 1 ? 'Envie sua captura e lidere!' : 'Envie seu peixe na régua/balança';

  return `
    <div class="podium-fisher-card pos-${position} is-open-slot">
      <div class="podium-trophy-thumb is-placeholder" title="Vaga ${position}º lugar aberta no pódio">
        <span class="thumb-fish-icon is-medal">${medalIcon}</span>
        <span class="podium-medal-badge">${medalIcon}</span>
      </div>

      <div class="podium-fisher-info">
        <strong class="podium-fisher-name is-placeholder">Pescador ${position}º Lugar</strong>
        <span class="podium-species-label is-slot-badge">${slotTitle}</span>
        <div class="podium-score-pill is-placeholder">
          <small>${slotHint}</small>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renderiza o Pódio Visual dos Top 3 do Torneio
 * Se não houver peixes suficientes, mantém os 3 degraus mockados prontos para preencher
 * @param {Array} top3 - Array com os 3 primeiros colocados
 * @param {string} [scoringType='weight'] - Critério de pontuação
 * @returns {string} HTML do pódio visual
 */
export function renderTournamentPodium(top3 = [], scoringType = 'weight') {
  const first = (Array.isArray(top3) && top3[0]) || null;
  const second = (Array.isArray(top3) && top3[1]) || null;
  const third = (Array.isArray(top3) && top3[2]) || null;
  const allEmpty = !first && !second && !third;

  return `
    <section class="tournament-podium-container" aria-label="Pódio do Torneio">
      ${allEmpty ? `
        <div class="podium-open-disclaimer">
          <span class="disclaimer-badge">🏆 PÓDIO EM DISPUTA ABERTA</span>
          <p>As colocações estão vagas. Envie sua foto auditada na régua/balança e assuma o topo!</p>
        </div>
      ` : ''}

      <div class="podium-stage">
        <!-- 2º LUGAR (PRATA) -->
        <div class="podium-step podium-step-2 ${second ? 'has-fisher' : 'empty-step'}">
          ${second ? renderPodiumFisherCard(second, 2, '🥈', scoringType) : renderPodiumEmptySlotCard(2, '🥈')}
          <div class="podium-pillar pillar-2">
            <span class="pillar-number">2</span>
          </div>
        </div>

        <!-- 1º LUGAR (OURO - CENTRO MAIS ALTO) -->
        <div class="podium-step podium-step-1 ${first ? 'has-fisher' : 'empty-step'}">
          ${first ? renderPodiumFisherCard(first, 1, '🥇', scoringType) : renderPodiumEmptySlotCard(1, '🥇')}
          <div class="podium-pillar pillar-1">
            <span class="pillar-crown">👑</span>
            <span class="pillar-number">1</span>
          </div>
        </div>

        <!-- 3º LUGAR (BRONZE) -->
        <div class="podium-step podium-step-3 ${third ? 'has-fisher' : 'empty-step'}">
          ${third ? renderPodiumFisherCard(third, 3, '🥉', scoringType) : renderPodiumEmptySlotCard(3, '🥉')}
          <div class="podium-pillar pillar-3">
            <span class="pillar-number">3</span>
          </div>
        </div>
      </div>
    </section>
  `;
}

/**
 * Renderiza o card individual de um pescador no pódio
 */
function renderPodiumFisherCard(fisher, position, medalIcon, scoringType) {
  const {
    fisherUid = '',
    fisherName = 'Pescador',
    avatarUrl = '',
    isPro = false,
    score = 0,
    scoreFormatted = '',
    species = '',
    photoUrl = '',
    submissionTime = ''
  } = fisher;

  const displayScore = scoreFormatted || formatTournamentScore(score, scoringType);
  const displayPhotoUrl = resolveTournamentPhoto(photoUrl);

  return `
    <div class="podium-fisher-card pos-${position}">
      <div class="podium-trophy-thumb ${photoUrl ? 'audit-photo-zoom-trigger' : 'fisher-profile-trigger'}"
           ${photoUrl
             ? `data-action="zoom-audit-photo" data-catch-id="${escapeHtml(fisher.id || '')}" data-photo-url="${escapeHtml(displayPhotoUrl)}" data-fisher-name="${escapeHtml(fisherName)}" data-score="${escapeHtml(displayScore)}" data-species="${escapeHtml(species || 'Troféu')}"`
             : `data-fisher-profile-uid="${escapeHtml(fisherUid)}" data-fisher-name="${escapeHtml(fisherName)}"`
           }
           role="button"
           tabindex="0"
           title="${photoUrl ? 'Clique para ampliar a foto auditada do troféu' : `Clique para ver o perfil de ${escapeHtml(fisherName)}`}"
           style="cursor: pointer;">
        ${photoUrl ? `
          <img src="${escapeHtml(displayPhotoUrl)}" alt="Troféu ${escapeHtml(species)}" class="podium-fish-photo" />
        ` : `
          <span class="thumb-fish-icon">🐟</span>
        `}
        <span class="podium-medal-badge">${medalIcon}</span>
      </div>

      <div class="podium-fisher-info">
        <strong class="podium-fisher-name fisher-profile-trigger"
                data-fisher-profile-uid="${escapeHtml(fisherUid)}"
                data-fisher-name="${escapeHtml(fisherName)}"
                role="button"
                tabindex="0"
                title="Clique para ver o perfil de ${escapeHtml(fisherName)}"
                style="cursor: pointer;">
          ${escapeHtml(fisherName)}
          ${isPro ? '<span class="pro-crown-inline" title="Pescador PRO">👑</span>' : ''}
        </strong>
        <span class="podium-species-label">${escapeHtml(species || 'Captura')}</span>
        <div class="podium-score-pill">
          <b>${escapeHtml(displayScore)}</b>
        </div>
      </div>
    </div>
  `;
}

/**
 * Renderiza a Tabela de Classificação do Torneio
 * @param {Array} leaderboard - Lista ordenada de colocações
 * @param {string} [scoringType='weight'] - Critério de pontuação
 * @returns {string} HTML da tabela
 */
export function renderTournamentLeaderboard(leaderboard = [], scoringType = 'weight') {
  if (!Array.isArray(leaderboard) || leaderboard.length === 0) {
    return `
      <div class="leaderboard-empty">
        <p>Ainda não há troféus computados neste torneio. Seja o primeiro a registrar!</p>
      </div>
    `;
  }

  const rows = leaderboard.map((row, idx) => {
    const pos = idx + 1;
    const medalIcon = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : `#${pos}`;
    const scoreText = row.scoreFormatted || formatTournamentScore(row.score, scoringType);
    const dateFormatted = row.capturedAt ? formatShortDate(row.capturedAt) : 'Registrado';

    return `
      <tr class="leaderboard-row ${pos <= 3 ? 'top-three-row pos-' + pos : ''}">
        <td class="col-pos">
          <span class="pos-badge">${medalIcon}</span>
        </td>
        <td class="col-fisher">
          <div class="fisher-cell fisher-profile-trigger"
               data-fisher-profile-uid="${escapeHtml(row.fisherUid || '')}"
               data-fisher-name="${escapeHtml(row.fisherName || 'Pescador')}"
               role="button"
               tabindex="0"
               title="Clique para ver o perfil de ${escapeHtml(row.fisherName || 'Pescador')}"
               style="cursor: pointer;">
            <span class="fisher-name">${escapeHtml(row.fisherName || 'Pescador')}</span>
            ${row.isPro ? '<span class="pro-crown-inline" title="Pescador PRO">👑</span>' : ''}
          </div>
        </td>
        <td class="col-species">
          <span class="species-tag">${escapeHtml(row.species || 'Troféu')}</span>
        </td>
        <td class="col-trophy-photo">
          ${row.photoUrl ? `
            <button type="button" class="trophy-preview-link trophy-preview-btn audit-photo-zoom-trigger" 
                    data-action="zoom-audit-photo" 
                    data-catch-id="${escapeHtml(row.id || '')}"
                    data-photo-url="${escapeHtml(resolveTournamentPhoto(row.photoUrl))}" 
                    data-fisher-name="${escapeHtml(row.fisherName || 'Pescador')}" 
                    data-score="${escapeHtml(scoreText)}" 
                    data-species="${escapeHtml(row.species || 'Troféu')}" 
                    title="Visualizar foto auditada com régua/balança">
              <img src="${escapeHtml(resolveTournamentPhoto(row.photoUrl))}" alt="Troféu" class="table-trophy-thumb" />
              <span class="audit-check-icon" title="Foto auditada">✓</span>
            </button>
          ` : `
            <span class="no-photo-dash">—</span>
          `}
        </td>
        <td class="col-score">
          <strong class="score-highlight">${escapeHtml(scoreText)}</strong>
        </td>
        <td class="col-date">
          <span class="date-text">${escapeHtml(dateFormatted)}</span>
        </td>
      </tr>
    `;
  }).join('');

  return `
    <div class="tournament-table-wrap">
      <table class="tournament-leaderboard-table" aria-label="Classificação Geral do Torneio">
        <thead>
          <tr>
            <th class="col-pos">Pos.</th>
            <th class="col-fisher">Pescador</th>
            <th class="col-species">Espécie</th>
            <th class="col-trophy-photo">Foto Auditada</th>
            <th class="col-score">Marca Oficial</th>
            <th class="col-date">Horário</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Renderiza o Header Hero Detalhado de um Torneio Selecionado
 * @param {Object} tournament
 * @param {Object} [options]
 * @returns {string} HTML do Hero
 */
export function renderTournamentDetailsHeader(tournament = {}, options = {}) {
  const {
    id = '',
    name = 'Torneio',
    coverPhotoUrl = '',
    whatsappLink = '',
    scoringType = 'weight',
    targetSpecies = 'Geral',
    startDate = '',
    endDate = '',
    rules = '',
    participantsCount = 0,
    accessMode = 'closed',
    requiresApproval = false
  } = tournament;

  const isPro = options.isPro !== false;
  const isClosed = accessMode ? accessMode === 'closed' : Boolean(requiresApproval);
  const isOpen = !isClosed;
  const isParticipant = options.isParticipant ?? true;
  const isCreator = options.isCreator ?? false;

  const scoringLabels = {
    weight: '⚖️ Disputa por Maior Peso (kg)',
    length: '📏 Disputa por Comprimento (cm na régua)',
    quantity: '🔢 Disputa por Quantidade de Peixes',
    target_species: `🎯 Espécie-Alvo Exclusiva: ${targetSpecies}`
  };

  const periodText = formatTournamentDates(startDate, endDate);

  return `
    <header class="tournament-details-hero">
      <div class="hero-cover-bg" style="${coverPhotoUrl ? `background-image: url('${escapeHtml(coverPhotoUrl)}');` : ''}">
        <div class="hero-overlay"></div>
      </div>

      <div class="hero-content">
        <div class="hero-top-bar">
          <button type="button" id="btnBackToTournaments" class="btn-back-nav" aria-label="Voltar para a lista de torneios">
            ← Todos os Torneios
          </button>
          <span class="hero-scoring-badge">${escapeHtml(scoringLabels[scoringType] || scoringLabels.weight)}</span>
        </div>

        <h1 class="hero-tournament-title">${escapeHtml(name)}</h1>
        <p class="hero-period-label">📅 Período Oficial: <b>${escapeHtml(periodText)}</b> · ${Number(participantsCount)} inscritos</p>

        <!-- Guardrail Jurídico Exclusivo: Toda resenha no WhatsApp -->
        <div class="hero-legal-callout">
          <span class="callout-shield-icon">🛡️</span>
          <div class="callout-text-wrap">
            <strong class="callout-headline">Ambiente Oficial de Resenha & Conversa:</strong>
            <p class="callout-desc">
              Não possuímos chat interno. Para resenhar, combinar caronas e tirar dúvidas, acesse o grupo oficial do WhatsApp da turma abaixo:
            </p>
          </div>
        </div>

        <div class="hero-actions-row">
          ${isClosed && !isParticipant ? `
            <button type="button" class="btn-arena-ranking btn-request-entry" data-action="request-join-tournament" data-id="${escapeHtml(id)}">
              <span>🔒 Solicitar Participação para Liberar o WhatsApp e Troféus</span>
            </button>
          ` : isOpen && !isParticipant ? `
            <button type="button" class="btn-arena-ranking btn-join-open" data-action="join-open-tournament" data-id="${escapeHtml(id)}">
              <span>🎣 Entrar no Torneio para Liberar o WhatsApp e Troféus</span>
            </button>
          ` : `
            ${whatsappLink ? `
              <a 
                href="${escapeHtml(whatsappLink)}" 
                target="_blank" 
                rel="noopener noreferrer" 
                class="btn-whatsapp-large" 
                title="Abrir Grupo do WhatsApp da Turma"
              >
                <span class="wa-large-icon">💬</span>
                <span>Entrar no Grupo do WhatsApp</span>
              </a>
            ` : ''}

            <button type="button" id="btnOpenSubmitCatchModal" class="btn-submit-trophy-action">
              <span class="btn-trophy-icon">📸</span>
              <span>Enviar Meu Peixe para a Disputa</span>
            </button>

            ${isOpen && !isCreator ? `
              <button type="button" class="btn-leave-tournament" data-action="leave-tournament" data-id="${escapeHtml(id)}" title="Sair deste torneio aberto">
                <span>🚪 Sair do Torneio</span>
              </button>
            ` : ''}

            ${isCreator ? `
              <button type="button" class="btn-cancel-tournament-hero" data-action="cancel-tournament" data-id="${escapeHtml(id)}" title="Cancelar e encerrar este torneio">
                <span>🗑️ Cancelar Torneio</span>
              </button>
            ` : ''}
          `}
        </div>
      </div>
    </header>
  `;
}

/**
 * Renderiza o Modal de Criação de Novo Torneio entre Amigos
 * @returns {string} HTML do modal
 */
export function renderCreateTournamentModal() {
  return `
    <div id="modalCreateTournament" class="diary-modal-backdrop is-closed" role="dialog" aria-modal="true" aria-labelledby="modalCreateTitle" hidden>
      <div class="diary-modal-window tournament-modal-window">
        <header class="diary-modal-header">
          <div class="modal-title-wrap">
            <span class="modal-lock-badge">🏆 TORNEIO PRIVADO ENTRE AMIGOS</span>
            <h2 id="modalCreateTitle" class="modal-main-title">Criar Novo Torneio de Pesca</h2>
          </div>
          <button type="button" id="btnCloseCreateTournamentModal" class="diary-modal-close" aria-label="Fechar">✕</button>
        </header>

        <form id="formCreateTournament" class="diary-modal-form">
          <!-- Alerta de Guardrail Jurídico -->
          <div class="modal-legal-warning">
            <span class="warning-icon">ℹ️</span>
            <div class="warning-text">
              <b>Diretriz de Conformidade:</b> O Maré Certa fornece a plataforma de validação de fotos e cálculo automático do pódio. A comunicação e resenha dos participantes ocorrem exclusivamente no grupo de WhatsApp da sua turma.
            </div>
          </div>

          <div class="diary-form-fields">
            <div class="form-group">
              <label for="inputTournName">Nome do Torneio *</label>
              <input 
                type="text" 
                id="inputTournName" 
                name="name" 
                required 
                placeholder="Ex: 1º Desafio Robaleiros de Cabedelo" 
                class="diary-input" 
              />
            </div>

            <div class="form-group">
              <label for="inputTournLocation">Localização / Região do Torneio *</label>
              <input 
                type="text" 
                id="inputTournLocation" 
                name="location" 
                required 
                list="coastalSpotsDatalist"
                placeholder="Ex: Cabedelo · PB ou Santos · SP" 
                class="diary-input" 
              />
              <small class="field-hint">Praia ou município da disputa para os filtros regionais.</small>
            </div>

            <div class="form-group">
              <label for="inputTournWhatsapp">Link do Grupo do WhatsApp da Turma *</label>
              <input 
                type="url" 
                id="inputTournWhatsapp" 
                name="whatsappLink" 
                required 
                placeholder="https://chat.whatsapp.com/ExemploDoSeuGrupo" 
                class="diary-input" 
              />
              <small class="field-hint">Os participantes clicarão neste link para entrar na resenha do WhatsApp.</small>
            </div>

            <div class="form-row">
              <div class="form-group flex-1">
                <label for="selectScoringType">Critério de Disputa *</label>
                <select id="selectScoringType" name="scoringType" class="diary-input">
                  <option value="weight">⚖️ Maior Peso (kg)</option>
                  <option value="length">📏 Maior Comprimento (cm na régua)</option>
                  <option value="quantity">🔢 Quantidade Total de Peixes</option>
                  <option value="target_species">🎯 Espécie-Alvo Específica</option>
                </select>
              </div>

              <div class="form-group flex-1" id="groupTargetSpecies">
                <label for="inputTargetSpecies">Espécie-Alvo</label>
                <input 
                  type="text" 
                  id="inputTargetSpecies" 
                  name="targetSpecies" 
                  placeholder="Ex: Robalo Flecha, Pampo..." 
                  class="diary-input" 
                />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group flex-1">
                <label for="inputStartDate">Data de Início *</label>
                <input type="datetime-local" id="inputStartDate" name="startDate" required class="diary-input diary-date-picker-input" onclick="try { this.showPicker && this.showPicker(); } catch {}" />
              </div>
              <div class="form-group flex-1">
                <label for="inputEndDate">Data de Término *</label>
                <input type="datetime-local" id="inputEndDate" name="endDate" required class="diary-input diary-date-picker-input" onclick="try { this.showPicker && this.showPicker(); } catch {}" />
              </div>
            </div>

            <div class="form-group">
              <label class="form-label-bold">Modo de Acesso ao Torneio *</label>
              <div class="access-mode-selector" id="tournAccessModeSelector">
                <label class="access-mode-card is-selected" for="accessModeClosed">
                  <input type="radio" id="accessModeClosed" name="accessMode" value="closed" checked />
                  <div class="access-mode-info">
                    <div class="access-mode-title-row">
                      <span class="mode-icon">🔒</span>
                      <strong class="mode-title">Grupo Fechado (Padrão)</strong>
                      <span class="mode-badge-closed">Requer Aprovação</span>
                    </div>
                    <p class="mode-desc">
                      Os pescadores devem <b>solicitar participação</b>. O link do WhatsApp e a tabela de disputa só são liberados após aprovação do organizador.
                    </p>
                  </div>
                </label>

                <label class="access-mode-card" for="accessModeOpen">
                  <input type="radio" id="accessModeOpen" name="accessMode" value="open" />
                  <div class="access-mode-info">
                    <div class="access-mode-title-row">
                      <span class="mode-icon">🌐</span>
                      <strong class="mode-title">Grupo Aberto</strong>
                      <span class="mode-badge-open">Entrada Livre</span>
                    </div>
                    <p class="mode-desc">
                      Qualquer pescador PRO pode entrar e sair do torneio a qualquer momento, acessando o WhatsApp e o ranking imediatamente.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div class="form-group">
              <label for="inputTournRules">Regras Específicas / Observações da Turma</label>
              <textarea 
                id="inputTournRules" 
                name="rules" 
                rows="3" 
                placeholder="Ex: Obrigatório foto nítida do peixe esticado na régua oficial ao lado da isca..." 
                class="diary-textarea"
              ></textarea>
            </div>
            <p class="form-hint" style="font-size:0.78rem;color:#9cc2cf;margin-top:4px;">
              ⏳ <b>Retenção de dados (LGPD):</b> Após o encerramento, o torneio fica disponível por <b>7 dias</b> para conferência do pódio e depois é removido automaticamente junto com as fotos vinculadas a ele.
            </p>
          </div>

          <footer class="diary-modal-actions">
            <button type="button" id="btnCancelCreateTournament" class="btn-diary-cancel">Cancelar</button>
            <button type="submit" id="btnSubmitCreateTournament" class="btn-diary-submit">
              <span>Criar Torneio & Gerar Ranking</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  `;
}

/**
 * Renderiza o Modal para envio de foto de captura auditada para o torneio
 * @param {Object} tournament
 * @returns {string} HTML do modal
 */
export function renderSubmitCatchModal(tournament = {}) {
  const {
    id = '',
    name = 'Torneio',
    scoringType = 'weight',
    targetSpecies = ''
  } = tournament;

  const isWeight = scoringType === 'weight';

  return `
    <div id="modalSubmitCatch" class="diary-modal-backdrop is-closed" role="dialog" aria-modal="true" aria-labelledby="modalSubmitTitle" hidden>
      <div class="diary-modal-window">
        <header class="diary-modal-header">
          <div class="modal-title-wrap">
            <span class="modal-lock-badge">📸 AUDITORIA ESPORTIVA</span>
            <h2 id="modalSubmitTitle" class="modal-main-title">Submeter Peixe para o Torneio</h2>
            <small class="modal-sub-tourn">${escapeHtml(name)}</small>
          </div>
          <button type="button" id="btnCloseSubmitModal" class="diary-modal-close" aria-label="Fechar">✕</button>
        </header>

        <form id="formSubmitTournamentCatch" class="diary-modal-form">
          <div class="modal-telemetry-preview">
            <div class="telemetry-preview-title">
              <span>⚠️ Regras Obrigatórias para Validação da Foto:</span>
            </div>
            <ul class="audit-rules-list">
              <li>A foto deve mostrar o peixe inteiro na régua oficial ou visor da balança.</li>
              <li>A captura deve ter ocorrido dentro da janela de horário do torneio.</li>
            </ul>
          </div>

          <!-- Upload da foto do peixe na régua/balança com Enquadramento e Zoom -->
          <div class="diary-photo-upload-zone" id="auditPhotoUploadZone">
            <input type="file" id="inputAuditPhoto" accept="image/*" class="diary-hidden-file-input" />
            <div class="upload-prompt" id="auditUploadPrompt" style="cursor: pointer;">
              <span class="upload-camera-icon">📏</span>
              <strong class="upload-prompt-text">Foto do Peixe na Régua ou Balança Digital</strong>
              <small class="upload-prompt-sub">Clique para selecionar foto · Enquadramento, rotação e zoom oficial</small>
            </div>
            <div class="upload-preview-wrap" id="auditPreviewWrap" style="display: none;">
              <div class="audit-crop-preview-box">
                <img id="imgAuditPreview" src="" alt="Foto auditada" class="upload-preview-img" />
                <div class="audit-preview-overlay-bar">
                  <span class="audit-preview-status-pill">✓ Foto enquadrada (WebP Otimizado)</span>
                  <div class="audit-preview-btn-group">
                    <button type="button" id="btnReCropAuditPhoto" class="btn-recrop-photo" title="Ajustar zoom e enquadramento novamente">
                      🔍 Reajustar Zoom
                    </button>
                    <button type="button" id="btnRemoveAuditPhoto" class="btn-remove-photo-styled" title="Trocar foto">
                      ✕ Trocar Foto
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="diary-form-fields">
            <div class="form-row">
              <div class="form-group flex-2">
                <label for="inputCatchSpecies">Espécie do Peixe *</label>
                <input 
                  type="text" 
                  id="inputCatchSpecies" 
                  name="species" 
                  required 
                  value="${escapeHtml(targetSpecies)}" 
                  placeholder="Ex: Robalo Flecha" 
                  class="diary-input" 
                />
              </div>

              <div class="form-group flex-1">
                <label for="inputCatchMeasure">
                  ${isWeight ? 'Peso Auditado (kg) *' : 'Comprimento (cm) *'}
                </label>
                <input 
                  type="number" 
                  id="inputCatchMeasure" 
                  name="score" 
                  step="${isWeight ? '0.01' : '0.5'}" 
                  min="0.1" 
                  required 
                  placeholder="${isWeight ? 'Ex: 3.42' : 'Ex: 58.5'}" 
                  class="diary-input" 
                />
              </div>
            </div>

            <div class="form-group">
              <label for="inputCatchBait">Isca Utilizada / Montagem</label>
              <input 
                type="text" 
                id="inputCatchBait" 
                name="bait" 
                placeholder="Ex: Camarão vivo na galhada com Jighead 14g" 
                class="diary-input" 
              />
            </div>
          </div>

          <footer class="diary-modal-actions">
            <button type="button" id="btnCancelSubmitModal" class="btn-diary-cancel">Cancelar</button>
            <button type="submit" id="btnConfirmSubmitCatch" class="btn-diary-submit">
              <span>Validar e Entrar no Ranking</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  `;
}

/**
 * Renderiza o Painel de Gestão e Auditoria do Organizador
 * Permite aprovar/recusar solicitações de entrada e homologar fotos auditadas na régua/balança.
 * @param {Object} tournament - Dados do torneio
 * @param {Object} [options] - Opções de controle
 * @returns {string} HTML do painel do organizador
 */
export function renderTournamentOrganizerPanel(tournament = {}, options = {}) {
  const {
    id = '',
    name = '',
    creatorName = 'Organizador',
    pendingRequests = [],
    pendingCatches = []
  } = tournament;

  const reqCount = Array.isArray(pendingRequests) ? pendingRequests.length : 0;
  const catchesCount = Array.isArray(pendingCatches) ? pendingCatches.length : 0;

  return `
    <section class="organizer-management-panel" aria-label="Painel de Moderação do Organizador">
      <header class="organizer-panel-header">
        <div class="organizer-panel-title">
          <span class="organizer-crown">🛡️</span>
          <div>
            <strong class="organizer-headline">Painel do Organizador: Auditoria & Moderação</strong>
            <p class="organizer-subline">Aprovação de participantes e validação oficial de fotos na régua/balança.</p>
          </div>
        </div>
        <div class="organizer-header-actions">
          <span class="organizer-badge-active">👑 Modo Organizador Ativo</span>
          <button type="button" class="btn-cancel-tournament" data-action="cancel-tournament" data-id="${escapeHtml(id)}" title="Cancelar e encerrar este torneio">
            <span>🗑️ Cancelar Torneio</span>
          </button>
        </div>
      </header>

      <div class="organizer-panel-grid">
        <!-- 1. SOLICITAÇÕES DE ENTRADA PENDENTES -->
        <div class="organizer-card-box">
          <div class="box-header">
            <h4>👥 Solicitações de Participação <span class="box-counter">(${reqCount})</span></h4>
          </div>
          ${reqCount === 0 ? `
            <div class="organizer-empty-state">
              <span>✓ Nenhuma solicitação pendente no momento.</span>
            </div>
          ` : `
            <ul class="organizer-requests-list">
              ${pendingRequests.map(r => `
                <li class="organizer-req-item">
                  <div class="req-fisher-info">
                    <strong class="req-fisher-name fisher-profile-trigger" data-fisher-profile-uid="${escapeHtml(r.uid)}" data-fisher-name="${escapeHtml(r.userName || 'Pescador')}" style="cursor:pointer;" title="Clique para ver o perfil completo deste pescador">
                      ${escapeHtml(r.userName || 'Pescador')}
                    </strong>
                    <span class="req-time">Solicitou em: ${r.requestedAt ? formatShortDate(r.requestedAt) : 'Hoje'}</span>
                  </div>
                  <div class="req-actions">
                    <button type="button" class="btn-approve-req" data-action="approve-join" data-id="${escapeHtml(id)}" data-uid="${escapeHtml(r.uid)}" title="Autorizar entrada no torneio">
                      ✓ Autorizar
                    </button>
                    <button type="button" class="btn-reject-req" data-action="reject-join" data-id="${escapeHtml(id)}" data-uid="${escapeHtml(r.uid)}" title="Recusar">
                      ✕ Recusar
                    </button>
                  </div>
                </li>
              `).join('')}
            </ul>
          `}
        </div>

        <!-- 2. AUDITORIA ESPORTIVA DE FOTOS -->
        <div class="organizer-card-box">
          <div class="box-header">
            <h4>📸 Auditoria de Fotos na Régua/Balança <span class="box-counter">(${catchesCount})</span></h4>
          </div>
          ${catchesCount === 0 ? `
            <div class="organizer-empty-state">
              <span>✓ Todas as capturas enviadas foram auditadas.</span>
            </div>
          ` : `
            <ul class="organizer-catches-list">
              ${pendingCatches.map(c => `
                <li class="organizer-catch-item">
                  <div class="catch-audit-thumb">
                    <button type="button" class="btn-audit-photo-zoom audit-photo-zoom-trigger" 
                            data-action="zoom-audit-photo" 
                            data-catch-id="${escapeHtml(c.id || '')}"
                            data-photo-url="${escapeHtml(resolveTournamentPhoto(c.photoUrl))}" 
                            data-fisher-name="${escapeHtml(c.fisherName || 'Pescador')}" 
                            data-score="${escapeHtml(c.scoreFormatted || `${c.score}`)}" 
                            data-species="${escapeHtml(c.species || 'Troféu')}" 
                            data-bait="${escapeHtml(c.bait || '')}" 
                            title="Ampliar foto para checagem da régua/balança">
                      <img src="${escapeHtml(resolveTournamentPhoto(c.photoUrl))}" alt="Foto da captura" />
                      <span class="zoom-indicator">🔍</span>
                    </button>
                  </div>
                  <div class="catch-audit-details">
                    <div class="catch-audit-line">
                      <strong class="catch-fisher-name fisher-profile-trigger" data-fisher-profile-uid="${escapeHtml(c.uid)}" data-fisher-name="${escapeHtml(c.fisherName || 'Pescador')}" style="cursor:pointer;" title="Ver perfil">
                        ${escapeHtml(c.fisherName || 'Pescador')}
                      </strong>
                      <span class="catch-spec-val">${escapeHtml(c.scoreFormatted || `${c.score}`)}</span>
                    </div>
                    <span class="catch-spec-species">🐟 ${escapeHtml(c.species || 'Captura')} ${c.bait ? `· Isca: ${escapeHtml(c.bait)}` : ''}</span>
                    <span class="catch-spec-date">Horário: ${c.caughtAt ? formatShortDate(c.caughtAt) : 'Hoje'}</span>
                  </div>
                  <div class="catch-audit-actions">
                    <button type="button" class="btn-approve-catch" data-action="approve-catch" data-id="${escapeHtml(id)}" data-catch-id="${escapeHtml(c.id)}" title="Homologar troféu no ranking">
                      ✓ Validar Troféu
                    </button>
                    <button type="button" class="btn-reject-catch" data-action="reject-catch" data-id="${escapeHtml(id)}" data-catch-id="${escapeHtml(c.id)}" title="Recusar foto inconclusiva">
                      ✕ Recusar
                    </button>
                  </div>
                </li>
              `).join('')}
            </ul>
          `}
        </div>
      </div>
    </section>
  `;
}

/**
 * Renderiza a lista de fotos enviadas e aprovadas do usuário no torneio,
 * com status de auditoria e opção de deletar caso mande a foto/medida errada.
 * @param {Object} tournament
 * @param {Object} options
 * @returns {string} HTML da seção
 */
export function renderUserTournamentSubmissions(tournament = {}, options = {}) {
  const { currentUid = '', userName = '', isCreator = false } = options;
  const scoringType = tournament.scoringType || 'weight';

  // Coleta todas as capturas aprovadas (leaderboard) pertencentes ao usuário (ou todas se for organizador)
  const approvedCatches = (tournament.leaderboard || []).filter(c => {
    if (isCreator) return true;
    return (currentUid && c.fisherUid === currentUid) || (userName && c.fisherName === userName);
  }).map(c => ({
    id: c.id || ('catch-appr-' + (c.fisherUid || '') + '-' + (c.score || '')),
    fisherUid: c.fisherUid || '',
    fisherName: c.fisherName || 'Pescador',
    species: c.species || 'Troféu',
    score: c.score,
    displayScore: c.scoreFormatted || formatTournamentScore(c.score, scoringType),
    photoUrl: c.photoUrl,
    date: c.capturedAt,
    displayDate: c.capturedAt ? formatShortDate(c.capturedAt) : 'Homologado',
    bait: c.bait || '',
    isApproved: true,
    isOwner: Boolean((currentUid && c.fisherUid === currentUid) || (userName && c.fisherName === userName) || isCreator)
  }));

  // Coleta todas as capturas pendentes de auditoria pertencentes ao usuário (ou todas se for organizador)
  const pendingCatches = (tournament.pendingCatches || []).filter(c => {
    if (isCreator) return true;
    return (currentUid && c.uid === currentUid) || (userName && c.fisherName === userName);
  }).map(c => ({
    id: c.id || ('catch-pend-' + (c.uid || '') + '-' + (c.score || '')),
    fisherUid: c.uid || c.fisherUid || '',
    fisherName: c.fisherName || 'Pescador',
    species: c.species || 'Troféu',
    score: c.score,
    displayScore: c.scoreFormatted || formatTournamentScore(c.score, scoringType),
    photoUrl: c.photoUrl,
    date: c.caughtAt,
    displayDate: c.caughtAt ? formatShortDate(c.caughtAt) : 'Enviado recentemente',
    bait: c.bait || '',
    isApproved: false,
    isOwner: Boolean((currentUid && c.uid === currentUid) || (userName && c.fisherName === userName) || isCreator)
  }));

  const allSubmissions = [...pendingCatches, ...approvedCatches];

  // Se o usuário não tiver nenhum envio e não for organizador, exibe card simples convidativo
  if (allSubmissions.length === 0) {
    return `
      <section class="tournament-user-submissions-section" aria-label="Fotos Enviadas no Torneio">
        <div class="user-submissions-header">
          <div class="header-left">
            <span class="header-icon">📸</span>
            <div>
              <h3 class="user-submissions-title">Minhas Fotos Enviadas & Status de Auditoria</h3>
              <p class="user-submissions-sub">Acompanhe suas capturas enviadas e aprovadas para esta disputa</p>
            </div>
          </div>
        </div>
        <div class="submissions-empty-state">
          <span class="empty-icon">🎣</span>
          <p>Você ainda não enviou nenhum peixe para este torneio.</p>
          <small>Clique em <b>"📸 Enviar Meu Peixe para a Disputa"</b> acima para enviar sua foto na régua ou balança!</small>
        </div>
      </section>
    `;
  }

  const itemsHtml = allSubmissions.map(item => {
    const displayPhoto = resolveTournamentPhoto(item.photoUrl);
    return `
      <li class="submission-card-item ${item.isApproved ? 'is-approved' : 'is-pending'}">
        <div class="submission-card-main">
          <div class="submission-thumb-wrap">
            <button type="button" class="btn-audit-photo-zoom audit-photo-zoom-trigger"
                    data-action="zoom-audit-photo"
                    data-catch-id="${escapeHtml(item.id)}"
                    data-photo-url="${escapeHtml(displayPhoto)}"
                    data-fisher-name="${escapeHtml(item.fisherName)}"
                    data-score="${escapeHtml(item.displayScore)}"
                    data-species="${escapeHtml(item.species)}"
                    data-bait="${escapeHtml(item.bait || '')}"
                    title="Clique para ampliar a foto auditada">
              <img src="${escapeHtml(displayPhoto)}" alt="Foto da captura" />
              <span class="zoom-indicator">🔍</span>
            </button>
          </div>
          <div class="submission-info-wrap">
            <div class="submission-top-row">
              <strong class="submission-species">🐟 ${escapeHtml(item.species)}</strong>
              <span class="submission-score-pill">${escapeHtml(item.displayScore)}</span>
            </div>
            <div class="submission-meta-row">
              <span class="submission-date">🕒 ${escapeHtml(item.displayDate)}</span>
              ${item.bait ? `<span class="submission-bait">🪱 Isca: ${escapeHtml(item.bait)}</span>` : ''}
              ${isCreator ? `<span class="submission-author">👤 ${escapeHtml(item.fisherName)}</span>` : ''}
            </div>
            <div class="submission-badge-row">
              ${item.isApproved ? `
                <span class="status-badge is-approved">✅ Aprovada no Pódio Oficial</span>
              ` : `
                <span class="status-badge is-pending">⏳ Aguardando Auditoria do Organizador</span>
              `}
            </div>
          </div>
        </div>
        ${item.isOwner ? `
          <div class="submission-action-col">
            <button type="button" 
                    class="btn-delete-submission" 
                    data-action="delete-tournament-catch" 
                    data-id="${escapeHtml(tournament.id || '')}" 
                    data-catch-id="${escapeHtml(item.id)}" 
                    data-catch-uid="${escapeHtml(item.fisherUid || '')}"
                    data-catch-score="${escapeHtml(String(item.score ?? ''))}"
                    data-catch-species="${escapeHtml(item.species || '')}"
                    data-catch-photo="${escapeHtml(item.photoUrl || '')}"
                    data-status="${item.isApproved ? 'approved' : 'pending'}"
                    title="Excluir este envio (caso tenha mandado a foto ou medida errada)">
              <span>🗑️ Deletar Envio</span>
            </button>
          </div>
        ` : ''}
      </li>
    `;
  }).join('');

  return `
    <section class="tournament-user-submissions-section" aria-label="Fotos Enviadas no Torneio">
      <div class="user-submissions-header">
        <div class="header-left">
          <span class="header-icon">📸</span>
          <div>
            <h3 class="user-submissions-title">${isCreator ? 'Fotos Enviadas & Gerenciamento da Disputa' : 'Minhas Fotos Enviadas & Aprovadas'}</h3>
            <p class="user-submissions-sub">Acompanhe suas capturas homologadas e exclua fotos enviadas por engano</p>
          </div>
        </div>
        <span class="submissions-counter-badge">${allSubmissions.length} ${allSubmissions.length === 1 ? 'envio' : 'envios'}</span>
      </div>
      <ul class="submissions-list">
        ${itemsHtml}
      </ul>
    </section>
  `;
}

/**
 * Renderiza a Tela Completa da Aba de Torneios
 * @param {Object} props
 * @returns {string} HTML completo
 */
export function renderTournamentsMainView(props = {}) {
  const {
    activeTournaments = [],
    selectedTournament = null,
    leaderboard = [],
    activeFilter = 'active',
    isPro = true,
    selectedLocation = 'all',
    currentUid = '',
    userName = ''
  } = props;

  // Se um torneio específico estiver aberto para visualização
  if (selectedTournament) {
    const isClosed = selectedTournament.accessMode ? selectedTournament.accessMode === 'closed' : Boolean(selectedTournament.requiresApproval);
    const isOpen = !isClosed;
    const isCreator = Boolean(
      (currentUid && selectedTournament.creatorUid && selectedTournament.creatorUid === currentUid) ||
      (userName && selectedTournament.creatorName === userName)
    );
    const isParticipant = Boolean(
      isCreator ||
      (currentUid && selectedTournament.participants && selectedTournament.participants[currentUid]) ||
      (!currentUid && !isClosed)
    );

    const heroHtml = renderTournamentDetailsHeader(selectedTournament, { isParticipant, isClosed, isOpen, isCreator, isPro });
    const organizerHtml = isCreator ? renderTournamentOrganizerPanel(selectedTournament, { isPro, isCreator: true, currentUid }) : '';
    const podiumHtml = renderTournamentPodium(leaderboard.slice(0, 3), selectedTournament.scoringType);
    const tableHtml = renderTournamentLeaderboard(leaderboard, selectedTournament.scoringType);
    const submissionsHtml = renderUserTournamentSubmissions(selectedTournament, { currentUid, userName, isCreator });

    return `
      <div class="tournaments-main-container">
        ${heroHtml}
        <div class="tournament-body-wrap">
          ${organizerHtml}
          ${podiumHtml}
          ${tableHtml}
          ${submissionsHtml}
        </div>
      </div>
    `;
  }

  const allTournaments = Array.isArray(props.allTournaments) ? props.allTournaments : activeTournaments;

  // Verifica se o usuário tem torneios criados ou participados para exibir os filtros especiais
  const hasCreatedTournaments = Boolean(
    (currentUid || userName) &&
    allTournaments.some(t => 
      (currentUid && t.creatorUid && t.creatorUid === currentUid) ||
      (userName && t.creatorName === userName)
    )
  );

  const hasJoinedTournaments = Boolean(
    currentUid &&
    allTournaments.some(t => {
      const isCreator = (t.creatorUid && t.creatorUid === currentUid) || (userName && t.creatorName === userName);
      const isParticipant = Boolean(t.participants && t.participants[currentUid]);
      return !isCreator && isParticipant;
    })
  );

  // Barra de filtro por localidade DINÂMICA: exibe apenas regiões que possuem torneios cadastrados!
  const availableLocations = (Array.isArray(props.availableLocations) && props.availableLocations.length > 0)
    ? props.availableLocations
    : Array.from(new Set(allTournaments.map(t => (t.location || '').trim()).filter(Boolean))).sort();

  const locationBarHtml = `
    <div class="tournaments-location-bar" role="toolbar" aria-label="Filtro regional de torneios">
      <span class="location-bar-icon">📍</span>
      <span class="location-bar-label">Filtros:</span>
      <div class="location-chips-wrap" id="tournamentsLocationChips">
        <button type="button" class="location-chip ${selectedLocation === 'all' ? 'is-active' : ''}" data-location="all">Todas as Regiões</button>
        ${hasCreatedTournaments ? `
          <button type="button" class="location-chip chip-my-tournaments ${selectedLocation === 'my_created' ? 'is-active' : ''}" data-location="my_created" title="Torneios organizados por você">
            👑 Meus Torneios
          </button>
        ` : ''}
        ${hasJoinedTournaments ? `
          <button type="button" class="location-chip chip-joined-tournaments ${selectedLocation === 'my_joined' ? 'is-active' : ''}" data-location="my_joined" title="Torneios em que você está participando">
            🎣 Torneios Inscritos
          </button>
        ` : ''}
        ${availableLocations.map(loc => `
          <button type="button" class="location-chip ${selectedLocation === loc ? 'is-active' : ''}" data-location="${escapeHtml(loc)}">${escapeHtml(loc)}</button>
        `).join('')}
      </div>
    </div>
  `;

  // Cabeçalho unificado: mantém somente "Torneios Privados entre Amigos" (sem banner PRO duplicado)
  const proBannerHtml = '';

  // Mensagens contextuais para feed vazio
  let emptyTitle = 'Nenhum Torneio Ativo nesta Região';
  let emptyDesc = 'Crie um torneio exclusivo para os amigos do seu WhatsApp e comece a disputa agora mesmo!';
  let emptyIcon = '🏆';

  if (selectedLocation === 'my_created') {
    emptyTitle = 'Você ainda não criou nenhum torneio';
    emptyDesc = 'Crie sua própria disputa, convide a turma no WhatsApp e acompanhe o pódio oficial!';
    emptyIcon = '👑';
  } else if (selectedLocation === 'my_joined') {
    emptyTitle = 'Você não está participando de nenhum torneio';
    emptyDesc = 'Navegue pelos torneios no feed e solicite sua entrada para disputar troféus com os pescadores!';
    emptyIcon = '🎣';
  }

  // Lista de torneios
  const cardsHtml = activeTournaments.length > 0
    ? `<div class="tournaments-cards-grid">${activeTournaments.map(t => renderTournamentCard(t, { isPro, currentUid, userName })).join('')}</div>`
    : `
      <div class="tournaments-empty-feed">
        <span class="empty-cup-icon">${emptyIcon}</span>
        <h3>${escapeHtml(emptyTitle)}</h3>
        <p>${escapeHtml(emptyDesc)}</p>
        <button type="button" id="btnEmptyCreateTourn" class="btn-primary-diary ${!isPro ? 'is-pro-locked' : ''}" ${!isPro ? 'data-pro-action="criar_torneio"' : ''}>
          <span>${isPro ? '🏆 Criar Meu Torneio de Pesca' : '🔒 Criar Meu Torneio (PRO)'}</span>
        </button>
      </div>
    `;

  return `
    <div class="tournaments-main-container">
      <div class="tournaments-header-bar">
        <div class="tournaments-title-block">
          <div class="title-with-chip">
            <span class="header-cup-icon">🏆</span>
            <h1 class="tournaments-main-title">Torneios Privados entre Amigos</h1>
            <span class="diary-pro-chip">PRO</span>
          </div>
          <p class="tournaments-main-sub">
            Crie disputas fechadas, acompanhe o pódio oficial e resenhe no grupo do WhatsApp da sua turma!
          </p>
        </div>

        <div class="tournaments-header-actions">
          <button type="button" id="btnOpenCreateTournament" class="btn-primary-diary ${!isPro ? 'is-pro-locked' : ''}" ${!isPro ? 'data-pro-action="criar_torneio"' : ''}>
            <span class="btn-icon">${isPro ? '➕' : '🔒'}</span>
            <span class="btn-text">${isPro ? 'Criar Novo Torneio' : 'Criar Torneio (PRO)'}</span>
          </button>
        </div>
      </div>

      ${proBannerHtml}
      ${locationBarHtml}

      <!-- Feed dos Torneios -->
      <section class="tournaments-feed-section">
        ${cardsHtml}
      </section>
    </div>
  `;
}

/**
 * Formata score de acordo com a modalidade
 */
function formatTournamentScore(score, scoringType) {
  const n = Number(score) || 0;
  if (scoringType === 'weight') return `${n.toFixed(2)} kg`;
  if (scoringType === 'length') return `${n.toFixed(1)} cm`;
  if (scoringType === 'quantity') return `${Math.round(n)} peixes`;
  return `${n}`;
}

/**
 * Formata período em string legível
 */
function formatTournamentDates(startStr, endStr) {
  try {
    const s = new Date(startStr);
    const e = new Date(endStr);
    const sFormatted = s.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const eFormatted = e.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return `${sFormatted} até ${eFormatted}`;
  } catch {
    return 'Datas oficiais';
  }
}

/**
 * Formata data curta
 */
function formatShortDate(dateStr) {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(dateStr);
  }
}

/**
 * Escape HTML
 */
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renderiza o Modal de Lightbox para Inspeção da Foto Auditada na Régua/Balança
 * Permite que organizadores e pescadores inspecionem em zoom a foto enviada
 * sem depender de links externos data: que navegadores bloqueiam.
 * @returns {string} HTML do modal lightbox
 */
export function renderAuditPhotoLightboxModal() {
  return `
    <div id="modalAuditPhotoLightbox" class="diary-modal-backdrop is-closed" role="dialog" aria-modal="true" aria-labelledby="auditLightboxTitle" hidden>
      <div class="diary-modal-window audit-lightbox-window">
        <header class="diary-modal-header">
          <div class="modal-title-wrap">
            <span class="modal-lock-badge">🔍 AUDITORIA DE FOTO OFICIAL</span>
            <h2 id="auditLightboxTitle" class="modal-main-title">Inspeção da Foto Auditada</h2>
            <small id="auditLightboxSub" class="modal-sub-tourn">Verificação de autenticidade na régua ou balança oficial</small>
          </div>
          <button type="button" id="btnCloseAuditLightbox" class="diary-modal-close" aria-label="Fechar">✕</button>
        </header>
        <div class="audit-lightbox-body">
          <div class="audit-lightbox-meta-bar" id="auditLightboxMeta">
            <!-- Dados dinâmicos do pescador, espécie e medida preenchidos via JS -->
          </div>
          <div class="audit-lightbox-img-wrap">
            <img id="auditLightboxImg" src="" alt="Foto auditada do peixe na régua ou balança" />
            <div id="auditLightboxFallbackMsg" class="audit-lightbox-fallback-msg" style="display: none;">
              <span>🐟 Foto em processamento ou aguardando conexão</span>
            </div>
          </div>
        </div>
        <footer class="diary-modal-actions">
          <button type="button" class="btn-diary-cancel" id="btnCloseAuditLightboxFooter">Fechar Inspeção</button>
        </footer>
      </div>
    </div>
  `;
}
