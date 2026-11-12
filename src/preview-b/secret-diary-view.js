/**
 * secret-diary-view.js · Maré Certa PRO
 * Componentes visuais para o Diário Secreto de Capturas (Offline-First com Carimbo Automático).
 * 
 * 1. Card do Diário com foto do troféu e fita/selo estético "🔒 100% Privado".
 * 2. Badges visuais do carimbo: Maré, Vento, Pressão, Lua, Isca.
 * 3. Widget de Inteligência de Retenção: "Seu Padrão de Pesca" (correlação de maré, vento e lua).
 * 4. Botão rápido flutuante (FAB) e cabeçalho de ação rápida "📸 Registrar Troféu no Diário".
 * 5. Modal de registro com auto-preenchimento das condições da maré congeladas no instante.
 */

import { TIDE_PHASES, analyzeCatchPatterns, getTacticalAdvice } from '../secret-diary-rules.js';

/**
 * Renderiza os badges do carimbo de telemetria ambiental
 * @param {Object} telemetry - Dados do carimbo de maré, vento, pressão e lua
 * @param {Object} [baitInfo] - Informações de isca e montagem
 * @returns {string} HTML com a grade de badges táteis
 */
export function renderTelemetryBadges(telemetry = {}, baitInfo = {}) {
  const {
    tideHeightM = null,
    tidePhase = null,
    tideTrend = '',
    windKmh = null,
    windDir = '',
    pressureHpa = null,
    pressureTrend = '',
    moonPhase = 'Lua',
    moonIllumination = null,
    solunarRating = ''
  } = telemetry;

  // Normalização da fase da maré (suporta string ou objeto do secret-diary-rules)
  let tidePhaseLabel = 'Maré Estável';
  let tideBadgeClass = 'badge-tide-default';
  let tideIcon = '🌊';

  if (typeof tidePhase === 'object' && tidePhase !== null) {
    tidePhaseLabel = tidePhase.label || tidePhase.shortLabel || 'Estágio de Maré';
    tideBadgeClass = tidePhase.badgeClass || 'badge-tide-default';
    tideIcon = tidePhase.icon || '🌊';
  } else if (typeof tidePhase === 'string' && tidePhase) {
    if (TIDE_PHASES[tidePhase]) {
      tidePhaseLabel = TIDE_PHASES[tidePhase].label;
      tideBadgeClass = TIDE_PHASES[tidePhase].badgeClass;
      tideIcon = TIDE_PHASES[tidePhase].icon;
    } else {
      tidePhaseLabel = tidePhase;
    }
  }

  const baitName = baitInfo?.bait || telemetry?.bait || '';
  const rigName = baitInfo?.rig || telemetry?.rig || '';

  const tideTrendIcon = tideTrend === 'subindo' ? '↗' : tideTrend === 'descendo' ? '↘' : '↔';
  const tideLabel = tideHeightM !== null 
    ? `${Number(tideHeightM).toFixed(1)}m · ${tidePhaseLabel} ${tideTrendIcon}` 
    : tidePhaseLabel;

  const windLabel = windKmh !== null 
    ? `${Number(windKmh).toFixed(0)} km/h ${windDir ? '· ' + windDir : ''}` 
    : (windDir || 'Vento registrado');

  const pressureLabel = pressureHpa !== null 
    ? `${Number(pressureHpa).toFixed(0)} hPa ${pressureTrend ? '(' + pressureTrend + ')' : ''}` 
    : 'Barômetro gravado';

  const moonLabel = moonIllumination !== null 
    ? `${moonPhase} (${moonIllumination}%)` 
    : moonPhase;

  const baitLabel = [baitName, rigName].filter(Boolean).join(' · ') || 'Isca não informada';

  return `
    <div class="diary-telemetry-grid" aria-label="Carimbo de Telemetria Automática">
      <div class="diary-stamp-badge stamp-tide ${tideBadgeClass}" title="Altura e estágio da maré no instante da captura">
        <span class="stamp-icon">${tideIcon}</span>
        <div class="stamp-data">
          <small class="stamp-title">Maré</small>
          <strong class="stamp-val">${escapeHtml(tideLabel)}</strong>
        </div>
      </div>

      <div class="diary-stamp-badge stamp-wind" title="Intensidade e quadrante do vento">
        <span class="stamp-icon">💨</span>
        <div class="stamp-data">
          <small class="stamp-title">Vento</small>
          <strong class="stamp-val">${escapeHtml(windLabel)}</strong>
        </div>
      </div>

      <div class="diary-stamp-badge stamp-pressure" title="Pressão barométrica no instante do peixe">
        <span class="stamp-icon">⏱️</span>
        <div class="stamp-data">
          <small class="stamp-title">Pressão</small>
          <strong class="stamp-val">${escapeHtml(pressureLabel)}</strong>
        </div>
      </div>

      <div class="diary-stamp-badge stamp-moon" title="Fase lunar e luminosidade no momento">
        <span class="stamp-icon">🌙</span>
        <div class="stamp-data">
          <small class="stamp-title">Lua</small>
          <strong class="stamp-val">${escapeHtml(moonLabel)}</strong>
        </div>
      </div>

      <div class="diary-stamp-badge stamp-bait" title="Isca utilizada e montagem de anzol/chumbada">
        <span class="stamp-icon">🪱</span>
        <div class="stamp-data">
          <small class="stamp-title">Isca / Montagem</small>
          <strong class="stamp-val">${escapeHtml(baitLabel)}</strong>
        </div>
      </div>

      ${solunarRating ? `
      <div class="diary-stamp-badge stamp-solunar" title="Avaliação da Teoria Solunar">
        <span class="stamp-icon">⭐</span>
        <div class="stamp-data">
          <small class="stamp-title">Solunar</small>
          <strong class="stamp-val">${escapeHtml(solunarRating)}</strong>
        </div>
      </div>` : ''}
    </div>
  `;
}

/**
 * Renderiza o Card de uma Captura no Diário Secreto
 * @param {Object} item - Objeto da captura com telemetria
 * @param {Object} [options] - Opções de visualização
 * @returns {string} HTML do card do diário
 */
export function renderSecretDiaryCard(item = {}, options = {}) {
  const {
    id = 'diary-' + Math.random().toString(36).substring(2, 9),
    species = 'Espécie Desconhecida',
    weightKg = null,
    lengthCm = null,
    photoUrl = '',
    capturedAt = new Date().toISOString(),
    locationName = 'Ponto de Pesca Protegido',
    secretNotes = '',
    bait = '',
    rig = '',
    telemetry = {},
    syncStatus = 'synced', // 'pending_sync' | 'synced'
    isPrivate = true
  } = item;

  const formattedDate = formatDiaryDate(capturedAt);
  const syncLabel = syncStatus === 'pending_sync' 
    ? '⚡ Salvo no celular (Sincroniza ao conectar 4G)' 
    : '✓ Salvo em Nuvem Criptografada';
  const syncClass = syncStatus === 'pending_sync' ? 'status-pending' : 'status-synced';

  const metricsBadges = [];
  if (weightKg !== null && weightKg > 0) {
    metricsBadges.push(`<span class="metric-pill weight-pill">⚖️ <b>${Number(weightKg).toFixed(2)} kg</b></span>`);
  }
  if (lengthCm !== null && lengthCm > 0) {
    metricsBadges.push(`<span class="metric-pill length-pill">📏 <b>${Number(lengthCm).toFixed(0)} cm</b></span>`);
  }

  // Dica tática automática de campo para a espécie
  const tacticalAdvice = getTacticalAdvice(species);
  const badgesHtml = renderTelemetryBadges(telemetry, { bait, rig });

  return `
    <article class="diary-secret-card" data-diary-id="${escapeHtml(id)}">
      <!-- Fita / Ribbon de Privacidade Estrita -->
      <div class="diary-card-ribbon" title="Este registro e o ponto exato são 100% invisíveis para outros pescadores">
        <span class="ribbon-lock-icon">🔒</span>
        <span class="ribbon-label">100% PRIVADO &amp; SIGILOSO</span>
      </div>

      <!-- Cabeçalho do Card -->
      <header class="diary-card-header">
        <div class="diary-species-wrap">
          <h3 class="diary-species-name">${escapeHtml(species)}</h3>
          <span class="diary-date-label">📅 ${escapeHtml(formattedDate)}</span>
        </div>
        <div class="diary-metrics-wrap">
          ${metricsBadges.join(' ')}
        </div>
      </header>

      <!-- Foto do Troféu com Selo de Proteção de Coordenadas -->
      <div class="diary-photo-container">
        ${photoUrl ? `
          <img 
            src="${escapeHtml(photoUrl)}" 
            alt="Troféu ${escapeHtml(species)}" 
            class="diary-trophy-img" 
            loading="lazy" 
          />
        ` : `
          <div class="diary-photo-placeholder">
            <span class="placeholder-icon">🎣</span>
            <span class="placeholder-text">Troféu Registrado sem Foto</span>
          </div>
        `}
        <div class="diary-spot-privacy-overlay">
          <span class="privacy-shield-icon">🛡️</span>
          <span class="privacy-spot-text">
            Pico: <b>${escapeHtml(locationName)}</b> (Coordenadas GPS Ocultas)
          </span>
        </div>
      </div>

      <!-- Carimbo Automático de Telemetria -->
      <div class="diary-card-body">
        <div class="diary-stamp-header">
          <span class="stamp-magic-icon">✨</span>
          <span class="stamp-magic-title">Carimbo de Condições Congeladas</span>
          <small class="stamp-magic-sub">Capturado no exato instante do peixe na linha</small>
        </div>
        ${badgesHtml}

        ${secretNotes ? `
          <div class="diary-secret-notes">
            <span class="notes-quote-icon">📝</span>
            <p class="notes-text">"${escapeHtml(secretNotes)}"</p>
          </div>
        ` : ''}

        ${tacticalAdvice ? `
          <div class="diary-tactical-tip">
            <span class="tactical-icon">💡</span>
            <span class="tactical-text"><b>Dica de Campo:</b> ${escapeHtml(tacticalAdvice.tip)}</span>
          </div>
        ` : ''}
      </div>

      <!-- Rodapé do Card com Status Offline-First -->
      <footer class="diary-card-footer">
        <span class="diary-sync-badge ${syncClass}">
          ${escapeHtml(syncLabel)}
        </span>
        <div class="diary-card-actions">
          <button type="button" class="diary-btn-action btn-share-anonymous" data-action="share-anonymous" title="Compartilhar foto no ranking mantendo o pesqueiro secreto anônimo">
            📢 Compartilhar (Sem Pico)
          </button>
          <button type="button" class="diary-btn-action btn-delete-catch" data-action="delete" title="Excluir este troféu do diário">
            🗑️
          </button>
        </div>
      </footer>
    </article>
  `;
}

/**
 * Renderiza o Widget de Inteligência de Retenção "Seu Padrão de Pesca"
 * Analisa e destaca as correlações de maior sucesso do pescador
 * @param {Object} patterns - Padrões calculados (ou saída de analyzeCatchPatterns)
 * @param {Object} [options] - Opções de exibição
 * @returns {string} HTML do widget
 */
export function renderFishingPatternWidget(patterns = {}, options = {}) {
  // Normalização para aceitar tanto analyzeCatchPatterns quanto objetos customizados
  const totalCatches = patterns.totalCatches || 0;
  const topSpecies = patterns.topSpeciesName || patterns.topSpecies || 'Robalo Flecha';
  const keyInsight = patterns.narrative || patterns.keyInsight || 'Aguardando mais capturas para calcular correlações.';
  
  const dominantTideLabel = patterns.dominantTide?.label || patterns.dominantTide?.name || 'Vazante (Reponto)';
  const dominantTidePct = patterns.dominantTide?.pct || patterns.dominantTide?.percent || 75;

  const dominantWindLabel = patterns.dominantWind?.label || patterns.dominantWind?.name || 'Vento Terral Calmo (SW)';
  const dominantWindPct = patterns.dominantWind?.pct || patterns.dominantWind?.percent || 68;

  const moonSizigiaPct = patterns.moonBreakdown?.sizigiaPct || 65;
  const moonLabel = moonSizigiaPct >= 50 ? 'Maré de Sizígia (Maré Viva)' : 'Maré de Quadratura (Maré Morta)';

  const topBaitLabel = patterns.topBait?.name || patterns.topBait || 'Camarão Vivo com Jighead';

  if (totalCatches < 1) {
    return `
      <section class="diary-pattern-widget empty-pattern">
        <div class="pattern-header">
          <span class="pattern-badge-pro">👑 INTELIGÊNCIA EXCLUSIVA PRO</span>
          <h2 class="pattern-title">🧠 Seu Padrão Pessoal de Pesca</h2>
        </div>
        <div class="pattern-empty-body">
          <div class="pattern-empty-icon">📊</div>
          <p class="pattern-empty-text">
            Registre seus primeiros troféus para o Maré Certa cruzar automaticamente a maré, o vento e a lua das suas capturas.
          </p>
          <small class="pattern-empty-sub">
            💡 Em poucas pescarias você saberá exatamente a maré em que os peixes mais atacam no seu ponto!
          </small>
        </div>
      </section>
    `;
  }

  return `
    <section class="diary-pattern-widget" aria-label="Widget Seu Padrão de Pesca">
      <div class="pattern-header">
        <div class="pattern-title-wrap">
          <span class="pattern-badge-pro">👑 INTELIGÊNCIA EXCLUSIVA PRO</span>
          <h2 class="pattern-title">🧠 Seu Padrão Pessoal de Pesca</h2>
          <span class="pattern-subtitle">Baseado em ${Number(totalCatches)} captura(s) carimbada(s) no seu diário</span>
        </div>
        <div class="pattern-header-badge">
          <span class="badge-accent">Alvo Principal: <b>${escapeHtml(topSpecies)}</b></span>
        </div>
      </div>

      <!-- Card do Insight Chave (Efeito UAU) -->
      <div class="pattern-insight-box">
        <span class="insight-lamp-icon">💡</span>
        <div class="insight-content">
          <strong class="insight-headline">Descoberta do seu Histórico:</strong>
          <p class="insight-text">${escapeHtml(keyInsight)}</p>
        </div>
      </div>

      <!-- Grade de Métricas Correlacionadas -->
      <div class="pattern-metrics-grid">
        <div class="pattern-metric-card tide-card">
          <div class="metric-icon-wrap">🌊</div>
          <div class="metric-data">
            <span class="metric-label">Maré Mais Produtiva</span>
            <strong class="metric-highlight">${escapeHtml(dominantTideLabel)}</strong>
            <div class="metric-progress-bar">
              <div class="progress-fill" style="width: ${Math.min(100, dominantTidePct)}%;"></div>
            </div>
            <span class="metric-stat">${Number(dominantTidePct)}% das suas capturas</span>
          </div>
        </div>

        <div class="pattern-metric-card wind-card">
          <div class="metric-icon-wrap">💨</div>
          <div class="metric-data">
            <span class="metric-label">Vento Predominante</span>
            <strong class="metric-highlight">${escapeHtml(dominantWindLabel)}</strong>
            <div class="metric-progress-bar">
              <div class="progress-fill" style="width: ${Math.min(100, dominantWindPct)}%;"></div>
            </div>
            <span class="metric-stat">${Number(dominantWindPct)}% de sucesso</span>
          </div>
        </div>

        <div class="pattern-metric-card moon-card">
          <div class="metric-icon-wrap">🌙</div>
          <div class="metric-data">
            <span class="metric-label">Comportamento Lunar</span>
            <strong class="metric-highlight">${escapeHtml(moonLabel)}</strong>
            <div class="metric-progress-bar">
              <div class="progress-fill" style="width: ${Math.min(100, moonSizigiaPct)}%;"></div>
            </div>
            <span class="metric-stat">${Number(moonSizigiaPct)}% em sizígia</span>
          </div>
        </div>

        <div class="pattern-metric-card bait-card">
          <div class="metric-icon-wrap">🪱</div>
          <div class="metric-data">
            <span class="metric-label">Isca / Montagem Campeã</span>
            <strong class="metric-highlight">${escapeHtml(topBaitLabel)}</strong>
            <span class="metric-stat">Maior taxa de troféus pesados</span>
          </div>
        </div>
      </div>

      <!-- Barra de Retenção e Incentivo -->
      <footer class="pattern-footer-banner">
        <span class="pattern-lock-icon">🔒</span>
        <span class="pattern-footer-text">
          Estes padrões são calculados exclusivamente para você e mantidos em sigilo absoluto.
        </span>
      </footer>
    </section>
  `;
}

/**
 * Renderiza a Barra de Ações / Cabeçalho do Diário Secreto
 * @param {Object} [props] - Propriedades e filtros
 * @returns {string} HTML do cabeçalho
 */
export function renderSecretDiaryHeaderBar(props = {}) {
  const {
    totalCatches = 0,
    activeSpeciesFilter = 'all',
    speciesList = ['Robalo Flecha', 'Pampo', 'Betara', 'Corvina', 'Garoupa', 'Xaréu', 'Badejo']
  } = props;

  const filterOptions = speciesList.map(sp => `
    <option value="${escapeHtml(sp)}" ${activeSpeciesFilter === sp ? 'selected' : ''}>
      ${escapeHtml(sp)}
    </option>
  `).join('');

  return `
    <div class="diary-header-bar">
      <div class="diary-header-info">
        <div class="diary-title-row">
          <span class="diary-main-icon">🔒</span>
          <h1 class="diary-main-title">Diário Secreto de Capturas</h1>
          <span class="diary-pro-chip">PRO</span>
        </div>
        <p class="diary-main-sub">
          Seu caderno de pesca 100% privado com carimbo automático de maré, vento e lua.
        </p>
      </div>

      <div class="diary-header-controls">
        <div class="diary-filter-wrap">
          <label for="diarySpeciesFilter" class="diary-filter-label">Filtrar:</label>
          <select id="diarySpeciesFilter" class="diary-species-select" aria-label="Filtrar capturas por espécie">
            <option value="all">Todas as Espécies (${totalCatches})</option>
            ${filterOptions}
          </select>
        </div>

        <button type="button" id="btnRegisterSecretCatch" class="btn-primary-diary" aria-label="Registrar novo troféu no diário">
          <span class="btn-icon">📸</span>
          <span class="btn-text">Registrar Troféu</span>
        </button>
      </div>
    </div>
  `;
}

/**
 * Renderiza o Botão Rápido Flutuante (Floating Action Button - FAB)
 * @param {Object} [options]
 * @returns {string} HTML do botão flutuante
 */
export function renderFloatingCatchButton(options = {}) {
  const { id = 'fabRegisterCatch', label = 'Registrar Troféu' } = options;

  return `
    <aside class="diary-floating-action-container" aria-label="Ação rápida de registro">
      <button type="button" id="${escapeHtml(id)}" class="diary-floating-btn" title="Registrar troféu agora com carimbo de maré instantâneo">
        <span class="fab-camera-icon">📸</span>
        <span class="fab-label">${escapeHtml(label)}</span>
        <span class="fab-offline-badge">⚡ Offline-First</span>
      </button>
    </aside>
  `;
}

/**
 * Renderiza o Estado Vazio do Diário Secreto
 * @returns {string} HTML do estado vazio
 */
export function renderEmptyDiaryState() {
  return `
    <div class="diary-empty-state">
      <div class="empty-icon-halo">
        <span class="empty-halo-icon">🎣</span>
      </div>
      <h3 class="empty-title">Seu Diário Secreto Está Pronto</h3>
      <p class="empty-desc">
        Tirou aquele troféu da água na praia, pedra ou mangue? Registre agora mesmo!
        O Maré Certa carimba a maré exata, a direção do vento e a fase da lua na hora,
        mesmo se você estiver sem sinal de internet na praia.
      </p>
      <div class="empty-features-list">
        <div class="empty-feature-item">
          <span class="feat-icon">🔒</span>
          <span><b>100% Sigiloso:</b> O segredo do seu pesqueiro nunca é revelado.</span>
        </div>
        <div class="empty-feature-item">
          <span class="feat-icon">⚡</span>
          <span><b>Funciona Sem Sinal:</b> Salva no celular e sincroniza quando voltar.</span>
        </div>
        <div class="empty-feature-item">
          <span class="feat-icon">🧠</span>
          <span><b>Padrão de Pesca:</b> Descubra a maré exata que mais rende peixe.</span>
        </div>
      </div>
      <button type="button" id="btnEmptyRegister" class="btn-primary-diary empty-cta-btn">
        <span>📸 Registrar Meu Primeiro Troféu</span>
      </button>
    </div>
  `;
}

/**
 * Renderiza o Modal de Cadastro de Troféu no Diário Secreto
 * @param {Object} currentConditions - Dados das condições atuais do local
 * @returns {string} HTML do modal
 */
export function renderSecretDiaryModal(currentConditions = {}) {
  const {
    tideHeightM = 0.5,
    tidePhase = 'Enchendo',
    windKmh = 11,
    windDir = 'Terral (SW)',
    pressureHpa = 1014,
    moonPhase = 'Crescente',
    locationName = 'Cabedelo / PB'
  } = currentConditions;

  return `
    <div id="modalSecretDiary" class="diary-modal-backdrop is-closed" role="dialog" aria-modal="true" aria-labelledby="modalDiaryTitle" hidden>
      <div class="diary-modal-window">
        <!-- Barra de Topo do Modal -->
        <header class="diary-modal-header">
          <div class="modal-title-wrap">
            <span class="modal-lock-badge">🔒 DIÁRIO 100% SIGILOSO</span>
            <h2 id="modalDiaryTitle" class="modal-main-title">Registrar Troféu de Pesca</h2>
          </div>
          <button type="button" id="btnCloseDiaryModal" class="diary-modal-close" aria-label="Fechar">✕</button>
        </header>

        <form id="formSecretDiary" class="diary-modal-form">
          <!-- Card de Telemetria Automática Congelada -->
          <div class="modal-telemetry-preview">
            <div class="telemetry-preview-title">
              <span class="preview-bolt">⚡</span>
              <span>Condições Ambientais Carimbadas Agora:</span>
            </div>
            <div class="telemetry-preview-chips">
              <span class="chip chip-tide">🌊 Maré: <b>${tideHeightM}m (${tidePhase})</b></span>
              <span class="chip chip-wind">💨 Vento: <b>${windKmh} km/h (${windDir})</b></span>
              <span class="chip chip-moon">🌙 Lua: <b>${moonPhase}</b></span>
              <span class="chip chip-baro">⏱️ <b>${pressureHpa} hPa</b></span>
            </div>
            <small class="telemetry-note">Gravado automaticamente no momento em que você bate a foto.</small>
          </div>

          <!-- Upload / Câmera da Foto -->
          <div class="diary-photo-upload-zone" id="diaryPhotoUploadZone">
            <input type="file" id="inputDiaryPhoto" accept="image/*" capture="environment" class="diary-hidden-file-input" />
            <div class="upload-prompt" id="uploadPrompt">
              <span class="upload-camera-icon">📷</span>
              <strong class="upload-prompt-text">Toque para Tirar Foto ou Escolher da Galeria</strong>
              <small class="upload-prompt-sub">Compressão instantânea WebP (economiza 98% da franquia 4G)</small>
            </div>
            <div class="upload-preview-wrap" id="uploadPreviewWrap" style="display: none;">
              <img id="imgDiaryPreview" src="" alt="Foto do troféu" class="upload-preview-img" />
              <button type="button" id="btnRemovePhoto" class="btn-remove-photo" title="Remover foto">✕</button>
            </div>
          </div>

          <!-- Campos de Dados da Captura -->
          <div class="diary-form-fields">
            <div class="form-row">
              <div class="form-group flex-2">
                <label for="diarySpeciesInput">Espécie do Peixe *</label>
                <input 
                  type="text" 
                  id="diarySpeciesInput" 
                  name="species" 
                  required 
                  placeholder="Ex: Robalo Flecha, Pampo, Corvina..." 
                  autocomplete="off"
                  class="diary-input" 
                />
              </div>

              <div class="form-group flex-1">
                <label for="diaryWeightInput">Peso (kg)</label>
                <input 
                  type="number" 
                  id="diaryWeightInput" 
                  name="weightKg" 
                  step="0.05" 
                  min="0" 
                  placeholder="Ex: 2.80" 
                  class="diary-input" 
                />
              </div>

              <div class="form-group flex-1">
                <label for="diaryLengthInput">Comprimento (cm)</label>
                <input 
                  type="number" 
                  id="diaryLengthInput" 
                  name="lengthCm" 
                  step="1" 
                  min="0" 
                  placeholder="Ex: 58" 
                  class="diary-input" 
                />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group flex-1">
                <label for="diaryBaitInput">Isca Utilizada</label>
                <input 
                  type="text" 
                  id="diaryBaitInput" 
                  name="bait" 
                  placeholder="Ex: Camarão vivo, corrupto, tuvira..." 
                  class="diary-input" 
                />
              </div>

              <div class="form-group flex-1">
                <label for="diaryRigInput">Montagem / Anzol / Chumbada</label>
                <input 
                  type="text" 
                  id="diaryRigInput" 
                  name="rig" 
                  placeholder="Ex: Jighead 14g, Chicote 2 anzóis..." 
                  class="diary-input" 
                />
              </div>
            </div>

            <div class="form-group">
              <label for="diarySpotName">Nome do Ponto / Pesqueiro (Segredo Pessoal)</label>
              <input 
                type="text" 
                id="diarySpotName" 
                name="locationName" 
                value="${escapeHtml(locationName)}" 
                placeholder="Ex: Canal da Barra, Pedra da Tartaruga..." 
                class="diary-input" 
              />
              <small class="field-hint">🛡️ Este nome NUNCA será compartilhado com outros usuários.</small>
            </div>

            <div class="form-group">
              <label for="diarySecretNotes">Anotações Secretas da Pescaria</label>
              <textarea 
                id="diarySecretNotes" 
                name="secretNotes" 
                rows="2" 
                placeholder="Ex: Bateu exatamente no estofo da maré baixa, água clara, arremesso rente à galhada..." 
                class="diary-textarea"
              ></textarea>
            </div>
          </div>

          <!-- Trava de Privacidade e Botão de Envio -->
          <footer class="diary-modal-actions">
            <div class="privacy-guarantee">
              <span class="guarantee-icon">🔒</span>
              <span>Protegido por Criptografia e Regras de Segurança do Perfil.</span>
            </div>

            <div class="modal-buttons">
              <button type="button" id="btnCancelDiaryModal" class="btn-diary-cancel">Cancelar</button>
              <button type="submit" id="btnSubmitSecretCatch" class="btn-diary-submit">
                <span>Salvar Troféu no Diário</span>
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  `;
}

/**
 * Renderiza a Visão Completa da Aba Diário Secreto
 * @param {Object} props
 * @returns {string} HTML completo do container
 */
export function renderSecretDiaryView(props = {}) {
  const {
    catches = [],
    patterns = null,
    activeSpeciesFilter = 'all',
    currentConditions = {}
  } = props;

  const headerHtml = renderSecretDiaryHeaderBar({
    totalCatches: catches.length,
    activeSpeciesFilter
  });

  const computedPatterns = patterns || (catches.length > 0 ? analyzeCatchPatterns(catches) : { totalCatches: 0 });
  const patternWidgetHtml = renderFishingPatternWidget(computedPatterns);

  const filteredCatches = activeSpeciesFilter === 'all' 
    ? catches 
    : catches.filter(c => c.species === activeSpeciesFilter);

  const cardsHtml = filteredCatches.length > 0
    ? `<div class="diary-cards-grid">${filteredCatches.map(c => renderSecretDiaryCard(c)).join('')}</div>`
    : renderEmptyDiaryState();

  const fabHtml = renderFloatingCatchButton();

  return `
    <div class="secret-diary-container">
      ${headerHtml}
      ${patternWidgetHtml}
      <div class="diary-content-area">
        ${cardsHtml}
      </div>
      ${fabHtml}
    </div>
  `;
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
 * Formata data
 */
function formatDiaryDate(dateStr) {
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return String(dateStr);
  }
}
