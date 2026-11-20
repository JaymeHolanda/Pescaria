import {
  nextFishingWindow,
  countdownText,
  forecastNow,
  dayWindowRange,
  PRESET_SPOTS,
  solunarPeriods,
  checkSolunarSync,
  checkWindowThunderstorm,
  getLightningRiskIndex,
  calculateCapePoints,
  calculateWmoPoints,
  calculateCarbonBonus,
  calculateLightningRiskScore,
  getPreWindowCautionAlert,
  resolveCoastOrientation,
  calculateSargassumIndex,
  recommendTackle,
  tideAmplitudeInfo,
  SPECIES_CATALOG,
  filterSpeciesCatalog,
  COASTAL_REGIONS,
  SEO_COASTAL_LOCATIONS,
  slugifyLocation,
  resolveSeoLocationBySlug,
  resolveLocationByQuery,
  COASTAL_ALIASES,
  searchCoastalLocations,
  buildAdaptiveSeoMetadata,
  renderSeoCityDynamicBlocksHtml,
  renderSeoNationalSiloDirectoryHtml,
  findNearbySeoLocations,
  getOfficialHarborForSeo,
  getRegionalSpeciesForSeo,
  coastalRegionFor,
  generateAstronomicalTideDay,
  generateFreshwaterDay
} from './model.js';
import { loadSpeciesPhoto, searchGlobalSpeciesAPI } from './species-photos.js';

export {
  forecastDays,
  PRESET_SPOTS,
  solunarPeriods,
  checkSolunarSync,
  checkWindowThunderstorm,
  getLightningRiskIndex,
  calculateCapePoints,
  calculateWmoPoints,
  calculateCarbonBonus,
  calculateLightningRiskScore,
  getPreWindowCautionAlert,
  resolveCoastOrientation,
  calculateSargassumIndex,
  recommendTackle,
  tideAmplitudeInfo,
  SPECIES_CATALOG,
  filterSpeciesCatalog,
  COASTAL_REGIONS,
  SEO_COASTAL_LOCATIONS,
  slugifyLocation,
  resolveSeoLocationBySlug,
  resolveLocationByQuery,
  COASTAL_ALIASES,
  searchCoastalLocations,
  buildAdaptiveSeoMetadata,
  renderSeoCityDynamicBlocksHtml,
  renderSeoNationalSiloDirectoryHtml,
  findNearbySeoLocations,
  getOfficialHarborForSeo,
  getRegionalSpeciesForSeo,
  coastalRegionFor,
  findNearestBrazilianHarbor,
  parseTabuaMareResponse,
  buildHarborTideDay,
  fetchBrazilianHarborTides,
  generateAstronomicalTideDay,
  generateFreshwaterDay
} from './model.js';

const $ = selector => document.querySelector(selector);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const decimal = n => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const svgNode = (tag, attrs) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};

let countdownTimer;
let activeAlertWindowKey = null;
const previousNumbers = new Map();
const metricFrames = new Map();

export function clearPreview(loading = false) {
  clearInterval(countdownTimer);
  const nw = $('#nextWindow');
  if (nw) {
    nw.setAttribute('aria-busy', String(loading));
    nw.dataset.active = 'false';
  }
  if ($('#nextWindowTitle')) $('#nextWindowTitle').textContent = loading ? 'Buscando sua próxima janela' : 'Janela indisponível';
  if ($('#nextWindowHours')) $('#nextWindowHours').textContent = '—';
  if ($('#nextWindowDate')) $('#nextWindowDate').textContent = loading ? 'Consultando os horários de maré…' : 'Tente atualizar a previsão.';
  if ($('#nextWindowCountdown')) $('#nextWindowCountdown').textContent = loading ? 'Atualizando…' : 'Sem dados';
  if ($('#nextWindowProgressWrap')) $('#nextWindowProgressWrap').hidden = true;
  if ($('#nextWindowSyncBadge')) $('#nextWindowSyncBadge').hidden = true;
  if ($('#nextWindowLink')) $('#nextWindowLink').onclick = event => event.preventDefault();
  if ($('#chartTools')) $('#chartTools').hidden = true;
  if ($('#chartTooltip')) $('#chartTooltip').hidden = true;
  for (const frame of metricFrames.values()) cancelAnimationFrame(frame);
  metricFrames.clear();
  previousNumbers.clear();
}

function renderCountdown(allDays, weather, selectDate, currentSolunar) {
  clearInterval(countdownTimer);
  const update = () => {
    const offset = weather.utc_offset_seconds || 0, now = Date.now();
    const next = nextFishingWindow(allDays, offset, now);
    const nw = $('#nextWindow');
    if (!nw) return;
    nw.setAttribute('aria-busy', 'false');
    if (!next) {
      $('#nextWindowTitle').textContent = 'Sem próxima janela calculada';
      $('#nextWindowHours').textContent = '—';
      $('#nextWindowDate').textContent = 'Não há horários futuros na previsão disponível.';
      $('#nextWindowCountdown').textContent = 'Dados insuficientes';
      nw.dataset.active = 'false';
      if ($('#nextWindowProgressWrap')) $('#nextWindowProgressWrap').hidden = true;
      if ($('#nextWindowSyncBadge')) $('#nextWindowSyncBadge').hidden = true;
      $('#nextWindowLink').onclick = null;
      return;
    }
    const lightningRisk = getLightningRiskIndex(next, weather);
    const hasThunder = lightningRisk.hasThunder;
    nw.classList.toggle('is-danger-thunderstorm', hasThunder);

    if (hasThunder) {
      $('#nextWindowTitle').innerHTML = '<span class="thunder-bolt-icon" aria-hidden="true">⚡</span> ALERTA DE PERIGO · TROVOADA PREVISTA';
      $('#nextWindowCountdown').textContent = `⚠️ NÃO PESQUE NA PRAIA · ÍNDICE DE RAIOS: ${lightningRisk.label.toUpperCase()}`;
      let dangerBanner = $('#nextWindowDangerAlert');
      if (!dangerBanner) {
        dangerBanner = document.createElement('div');
        dangerBanner.id = 'nextWindowDangerAlert';
        dangerBanner.className = 'window-danger-banner';
        dangerBanner.setAttribute('role', 'alert');
        const targetHours = $('#nextWindowHours');
        if (targetHours) targetHours.after(dangerBanner);
      }
      dangerBanner.innerHTML = `<div class="danger-header"><span class="danger-icon" aria-hidden="true">⚡</span><strong>AVISO DE PERIGO: RISCO EXTREMO DE DESCARGAS ELÉTRICAS</strong><span class="danger-risk-pill is-risk-${lightningRisk.level}">Índice de Raios: <b>${lightningRisk.label}</b></span></div><p class="danger-body">Previsão de tempestade com raios (Índice: <b>${lightningRisk.label}</b>)! <b>NUNCA pesque na praia com varas de carbono ou grafite</b>. Por serem condutoras, elas funcionam como para-raios na areia e atraem descargas fatais. Saia da beira d'água e procure abrigo seguro imediatamente.</p>`;
      dangerBanner.hidden = false;
    } else {
      $('#nextWindowTitle').textContent = next.active
        ? (next.isSolunar ? 'Janela Solunar em andamento!' : 'Janela de pesca em andamento!')
        : (next.isSolunar ? 'Sua próxima janela solunar ideal' : 'Sua próxima janela ideal');
      const dangerBanner = $('#nextWindowDangerAlert');
      if (dangerBanner) dangerBanner.remove();
    }

    $('#nextWindowHours').textContent = `${next.startHour} — ${next.endHour}`;
    const label = date => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    const dateLabel = next.previousDay ? `${label(next.startDate)} → ${label(next.endDate)}` : next.startDate === forecastNow(now, offset).slice(0, 10) ? 'Hoje' : label(next.startDate);
    const peakText = next.isSolunar
      ? ` · ${next.label || 'Pico Solunar (Água Doce)'}`
      : (Number.isFinite(next.peakLevel) ? ` · Preamar ${decimal(next.peakLevel)} m` : '');
    $('#nextWindowDate').textContent = `${dateLabel} · horário local${peakText}`;
    if (!hasThunder) {
      $('#nextWindowCountdown').textContent = `${next.active ? 'Encerra' : 'Começa'} em ${countdownText((next.active ? next.end : next.start) - now)}`;
    }
    nw.dataset.active = String(next.active);

    const progWrap = $('#nextWindowProgressWrap');
    const progBar = $('#nextWindowProgressBar');
    const progText = $('#nextWindowProgressText');
    if (progWrap && progBar && progText) {
      if (next.active) {
        progWrap.hidden = false;
        progBar.style.width = `${next.progress}%`;
        progText.textContent = `${next.progress}% da janela concluída · Maré enchendo rumo ao pico`;
      } else {
        const diffHours = Math.max(0, (next.start - now) / 3600000);
        const prepPct = Math.round(Math.max(8, Math.min(95, (1 - Math.min(diffHours, 12) / 12) * 100)));
        progWrap.hidden = false;
        progBar.style.width = `${prepPct}%`;
        progText.textContent = diffHours <= 2 ? 'Prepare o material! Menos de 2h para o início' : 'Contagem regressiva para a enchente';
      }
    }

    const syncBadge = $('#nextWindowSyncBadge');
    if (syncBadge) {
      if (hasThunder) {
        syncBadge.hidden = false;
        syncBadge.className = 'b-sync-badge is-danger';
        syncBadge.textContent = '⚡ PERIGO: RISCO DE RAIOS';
      } else {
        syncBadge.className = 'b-sync-badge';
        if (currentSolunar) {
          const sync = checkSolunarSync(next, currentSolunar);
          if (sync) {
            syncBadge.hidden = false;
            syncBadge.textContent = `⚡ ${sync.badge} (${sync.period})`;
          } else {
            syncBadge.hidden = true;
          }
        } else {
          syncBadge.hidden = true;
        }
      }
    }

    $('#nextWindowLink').onclick = () => selectDate(next.endDate);

    const alertBtn = $('#windowAlertBtn');
    if (alertBtn) {
      const windowKey = `${next.startDate}-${next.startHour}`;
      const isArmed = activeAlertWindowKey === windowKey;
      alertBtn.setAttribute('aria-pressed', String(isArmed));
      alertBtn.textContent = isArmed ? '🔔 Alerta ativo para esta janela' : '🔔 Lembrar janela';
      alertBtn.onclick = async () => {
        if (activeAlertWindowKey === windowKey) {
          activeAlertWindowKey = null;
          alertBtn.setAttribute('aria-pressed', 'false');
          alertBtn.textContent = '🔔 Lembrar janela';
          showToast('Lembrete da janela desativado.');
          return;
        }
        if ('Notification' in window && Notification.permission === 'default') {
          try { await Notification.requestPermission(); } catch {}
        }
        activeAlertWindowKey = windowKey;
        alertBtn.setAttribute('aria-pressed', 'true');
        alertBtn.textContent = '🔔 Alerta ativo para esta janela';
        showToast(`Alerta programado para a janela ${next.startHour} — ${next.endHour}!`);
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('Maré Certa · Lembrete Ativado', {
              body: `Janela monitorada: ${next.startHour} às ${next.endHour} (${dateLabel}). Boa pescaria!`
            });
          } catch {}
        }
      };
    }
  };
  update();
  countdownTimer = setInterval(update, 15000);
}

export function showToast(text) {
  let toast = $('#bToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'bToast';
    toast.className = 'b-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.append(toast);
  }
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('visible'), 3400);
}

function animateNumbers() {
  for (const id of ['windSpeed', 'uvIndex', 'moonPercent']) {
    const element = document.getElementById(id);
    if (!element) continue;
    const text = element.textContent;
    const target = Number.parseFloat(text.replace(',', '.'));
    const before = previousNumbers.get(id);
    cancelAnimationFrame(metricFrames.get(id));
    previousNumbers.set(id, target);
    if (!Number.isFinite(target) || !Number.isFinite(before) || before === target || reduced()) continue;
    const suffix = text.endsWith('%') ? '%' : '', precision = text.includes(',') ? 1 : 0, start = performance.now();
    const tick = now => {
      const progress = Math.min(1, (now - start) / 450);
      const value = before + (target - before) * (1 - Math.pow(1 - progress, 3));
      element.textContent = value.toLocaleString('pt-BR', { maximumFractionDigits: precision }) + suffix;
      if (progress < 1) metricFrames.set(id, requestAnimationFrame(tick)); else element.textContent = text;
    };
    metricFrames.set(id, requestAnimationFrame(tick));
  }
}

function interactiveChart({ date, points, events = [], allDays, weather, solunar }) {
  const chart = $('#tideChart'), tools = $('#chartTools'), tooltip = $('#chartTooltip'), slider = $('#chartScrub');
  if (!chart || !tools || !tooltip || !slider) return;
  tools.hidden = !points.length;
  tooltip.hidden = true;
  chart.onpointermove = null;
  chart.onpointerleave = null;
  if (!points.length) return;

  const ampBadge = $('#tideAmplitudeBadge');
  if (ampBadge) {
    if (points[0]?.isSolunar) {
      ampBadge.hidden = false;
      ampBadge.textContent = '🌟 Ciclo Solunar: Água Doce / Represas';
    } else {
      const amp = tideAmplitudeInfo(points, events);
      if (amp) {
        ampBadge.hidden = false;
        ampBadge.textContent = `Amplitude: ${decimal(amp.amplitude)} m · ${amp.category}`;
      } else {
        ampBadge.hidden = true;
      }
    }
  }

  const left = 42, right = 744, top = 25, bottom = 216;
  const levels = points.map(p => p.level), min = Math.min(...levels), max = Math.max(...levels), span = max - min || 1;
  const minute = time => Number(time.slice(11, 13)) * 60 + Number(time.slice(14, 16));
  const x = time => left + minute(time) / 1440 * (right - left);
  const y = level => top + (max - level) / span * (bottom - top);

  const bands = svgNode('g', { class: 'chart-window-bands', 'aria-hidden': 'true' });
  for (const event of allDays.flatMap(day => day.events).filter(e => e.type === 'high')) {
    const range = dayWindowRange(event, date);
    if (!range) continue;
    const start = left + range.start / 1440 * (right - left), end = left + range.end / 1440 * (right - left);
    bands.append(svgNode('rect', { x: start, y: top, width: Math.max(0, end - start), height: bottom - top, rx: 6, class: 'chart-window-band' }));
  }

  if (solunar?.majors) {
    for (const major of solunar.majors) {
      if (major.endMin > major.startMin) {
        const sx = left + major.startMin / 1440 * (right - left);
        const ex = left + major.endMin / 1440 * (right - left);
        bands.append(svgNode('rect', { x: sx, y: bottom - 5, width: Math.max(4, ex - sx), height: 4, rx: 2, class: 'chart-solunar-bar' }));
      }
    }
  }

  const defs = chart.querySelector('defs');
  if (defs) defs.after(bands);

  const nowLocal = forecastNow(Date.now(), weather.utc_offset_seconds || 0);
  if (nowLocal.startsWith(date)) {
    chart.append(svgNode('line', { x1: x(nowLocal), x2: x(nowLocal), y1: top, y2: bottom, class: 'chart-now', 'aria-hidden': 'true' }));
  }
  const crosshair = svgNode('line', { y1: top, y2: bottom, class: 'chart-crosshair', 'aria-hidden': 'true' });
  const dot = svgNode('circle', { r: 5.5, class: 'chart-inspect-dot', 'aria-hidden': 'true' });
  chart.append(crosshair, dot);
  slider.max = points.length - 1;
  let selected = points.reduce((best, p, i) => Math.abs(minute(p.time) - 720) < Math.abs(minute(points[best].time) - 720) ? i : best, 0);

  const getTideTrend = idx => {
    const prev = points[Math.max(0, idx - 1)];
    const next = points[Math.min(points.length - 1, idx + 1)];
    if (!prev || !next) return '';
    const diff = next.level - prev.level;
    if (Math.abs(diff) < 0.015) return ' · Estofa';
    return diff > 0 ? ' · Enchendo ↑' : ' · Vazando ↓';
  };

  const show = (index, floating = false) => {
    selected = Math.max(0, Math.min(points.length - 1, index));
    const p = points[selected], xx = x(p.time), yy = y(p.level);
    const trend = getTideTrend(selected);
    const label = p.isSolunar
      ? `${p.time.slice(11, 16)} · Atividade Solunar: ${Math.round(p.level * 100)}%`
      : `${p.time.slice(11, 16)} · ${decimal(p.level)} m${trend}`;
    crosshair.setAttribute('x1', xx);
    crosshair.setAttribute('x2', xx);
    dot.setAttribute('cx', xx);
    dot.setAttribute('cy', yy);
    slider.value = selected;
    slider.setAttribute('aria-valuetext', label);
    $('#chartReadout').textContent = label;
    tooltip.textContent = label;
    tooltip.hidden = !floating;
    if (floating) {
      const bounds = chart.getBoundingClientRect(), wrap = chart.parentElement.getBoundingClientRect();
      tooltip.style.left = `${Math.max(85, Math.min(wrap.width - 85, bounds.left - wrap.left + xx / 760 * bounds.width))}px`;
      tooltip.style.top = `${bounds.top - wrap.top + yy / 250 * bounds.height - 14}px`;
    }
  };
  slider.oninput = () => show(Number(slider.value));
  chart.onpointermove = event => {
    const bounds = chart.getBoundingClientRect(), mx = (event.clientX - bounds.left) / bounds.width * 760;
    const index = points.reduce((best, p, i) => Math.abs(x(p.time) - mx) < Math.abs(x(points[best].time) - mx) ? i : best, 0);
    show(index, true);
  };
  chart.onpointerleave = () => { tooltip.hidden = true; };
  show(selected);
  if (!reduced()) {
    const line = chart.querySelector('.tide-line');
    if (line && typeof line.getTotalLength === 'function') {
      const length = line.getTotalLength();
      line.animate([{ strokeDasharray: `${length} ${length}`, strokeDashoffset: length }, { strokeDasharray: `${length} ${length}`, strokeDashoffset: 0 }], { duration: 700, easing: 'ease-out' });
    }
    const area = chart.querySelector('.tide-area');
    if (area && typeof area.animate === 'function') {
      area.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700 });
    }
  }
}

let lastSolunarTackleInput = null;
let syncSpeciesBaitProState = () => {};

function isProMemberActive() {
  if (typeof window !== 'undefined' && typeof window.isUserPro === 'function') {
    return Boolean(window.isUserPro());
  }
  return false;
}

function renderSolunarAndTackle(input) {
  if (input) {
    lastSolunarTackleInput = input;
  }
  const { date, weather, marine, location, selectedDay = 0 } = lastSolunarTackleInput || {};
  const solunarEl = $('#solunarPanelContent');
  const tackleEl = $('#tackleAdvisorContent');
  if (!solunarEl && !tackleEl) return;
  if (!date) return;

  const moonPhase = weather?.daily?.moon_phase?.[selectedDay] ?? 0;
  const solunar = solunarPeriods(date, moonPhase, location?.longitude ?? -34.8631);

  if (solunarEl) {
    solunarEl.innerHTML = `
      <div class="solunar-header-row">
        <div class="solunar-score-pill">
          <span class="solunar-score-num">${solunar.score}%</span>
          <div>
            <strong>Atividade ${solunar.rating}</strong>
            <small>Baseado no trânsito lunar e alinhamento solar</small>
          </div>
        </div>
      </div>
      <div class="solunar-periods-grid">
        ${solunar.majors.map(m => `
          <div class="solunar-period-card major">
            <span class="solunar-tag">⚡ PERÍODO MAIOR · 2H</span>
            <strong>${m.startHour} — ${m.endHour}</strong>
            <small>${m.label}</small>
          </div>
        `).join('')}
        ${solunar.minors.map(m => `
          <div class="solunar-period-card minor">
            <span class="solunar-tag">🌙 PERÍODO MENOR · 1H</span>
            <strong>${m.startHour} — ${m.endHour}</strong>
            <small>${m.label}</small>
          </div>
        `).join('')}
      </div>
    `;
  }

  if (tackleEl) {
    const dayPrefix = `${date}T`;
    const waveTimes = marine?.hourly?.time || [];
    const dayWaves = [];
    const dayPeriods = [];
    waveTimes.forEach((t, i) => {
      if (t.startsWith(dayPrefix)) {
        const w = marine.hourly.wave_height?.[i];
        const p = marine.hourly.wave_period?.[i];
        if (Number.isFinite(w)) dayWaves.push(w);
        if (Number.isFinite(p)) dayPeriods.push(p);
      }
    });
    const avgWave = dayWaves.length ? dayWaves.reduce((a, b) => a + b, 0) / dayWaves.length : null;
    const avgPeriod = dayPeriods.length ? dayPeriods.reduce((a, b) => a + b, 0) / dayPeriods.length : null;
    const maxWind = weather?.daily?.wind_speed_10m_max?.[selectedDay] ?? null;

    const isFreshwater = !dayWaves.length;
    const tackle = recommendTackle({ waveHeight: avgWave, wavePeriod: avgPeriod, windSpeed: maxWind, isFreshwater });
    const isPro = isProMemberActive();
    const tackleProBadge = $('#tackleProBadge');
    if (tackleProBadge) {
      tackleProBadge.textContent = isPro ? '👑 PRO Ativo' : '🔒 Exclusivo PRO';
      tackleProBadge.className = `pro-feature-pill ${isPro ? 'is-pro-unlocked' : 'is-pro-locked'}`;
    }

    if (isPro) {
      tackleEl.innerHTML = `
        <div class="tackle-status-banner">
          <span class="tackle-condition-badge">🌊 ${tackle.condition}</span>
        </div>
        <div class="tackle-grid">
          <div class="tackle-item">
            <span class="tackle-label">⚓ CHUMBADA IDEAL</span>
            <strong>${tackle.sinker}</strong>
            <p>${tackle.sinkerNote}</p>
          </div>
          <div class="tackle-item">
            <span class="tackle-label">🪝 CHICOTE & PERNADAS</span>
            <strong>${tackle.rig}</strong>
            <p>${tackle.rigNote}</p>
          </div>
          <div class="tackle-item">
            <span class="tackle-label">🧵 LINHA & ARRANQUE</span>
            <strong>${tackle.line}</strong>
            <p>${tackle.strategy}</p>
          </div>
        </div>
      `;
    } else {
      tackleEl.innerHTML = `
        <div class="tackle-pro-locked-wrap" data-pro-action="equipamento" role="button" tabindex="0" aria-label="Equipamento sugerido exclusivo para membros do Clube Pescador PRO">
          <div class="tackle-blurred-preview" aria-hidden="true">
            <div class="tackle-status-banner">
              <span class="tackle-condition-badge">🌊 ${tackle.condition}</span>
            </div>
            <div class="tackle-grid">
              <div class="tackle-item">
                <span class="tackle-label">⚓ CHUMBADA IDEAL</span>
                <strong>Pirâmide 120g a 150g</strong>
                <p>Fixação ideal na areia conforme correnteza lateral e período das ondas.</p>
              </div>
              <div class="tackle-item">
                <span class="tackle-label">🪝 CHICOTE & PERNADAS</span>
                <strong>Duplo com rotor · Anzol #2 a #1/0</strong>
                <p>Pernadas de fluorocarbono ajustadas à turbidez e agitação da arrebentação.</p>
              </div>
              <div class="tackle-item">
                <span class="tackle-label">🧵 LINHA & ARRANQUE</span>
                <strong>Multi 0.16mm + Shock Leader 0.45mm</strong>
                <p>Estratégia calibrada para o vento e altura de onda previstos hoje.</p>
              </div>
            </div>
          </div>
          <div class="tackle-pro-lock-overlay">
            <span class="pro-lock-pill">🔒 RECURSO CLUBE PESCADOR PRO</span>
            <h3>Consultor de Equipamento Sugerido</h3>
            <p>Desbloqueie o cálculo automático de chumbada, chicote, anzol e linha calibrado para as ondas e vento de hoje.</p>
            <button type="button" class="primary-action-btn tackle-unlock-btn" data-pro-action="equipamento">👑 Liberar Equipamento Sugerido</button>
          </div>
        </div>
      `;
    }
  }

  return solunar;
}

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const FISH_FALLBACK_SVG = '<svg viewBox="0 0 120 60" aria-hidden="true"><path d="M8 30c14-18 40-24 64-14l18-12-4 26 4 26-18-12C48 54 22 48 8 30z"/><circle cx="26" cy="27" r="3"/></svg>';

const speciesState = { location: null, autoRegion: null, region: 'auto', water: 'all', zone: 'all', bait: 'all', query: '', dynamicResults: [], searchingGlobal: false };
let renderSpeciesCatalog = () => {};
let photoObserver = null;
let globalSearchDebounceTimer = null;

function storedLocation() {
  try { return JSON.parse(localStorage.getItem('mare-certa-location')); } catch { return null; }
}

function locationLabel(location) {
  if (!location) return '';
  return [location.name, location.admin1].filter(Boolean).join(', ');
}

function hydratePhoto(figure) {
  if (!figure || figure.dataset.state !== 'idle') return;
  figure.dataset.state = 'loading';
  loadSpeciesPhoto(figure.dataset.taxon).then(photo => {
    if (!figure.isConnected) return;
    if (!photo) { figure.dataset.state = 'fallback'; return; }
    const img = figure.querySelector('img');
    const credit = figure.querySelector('figcaption');
    img.onload = () => { figure.dataset.state = 'ready'; };
    img.onerror = () => { figure.dataset.state = 'fallback'; };
    img.src = photo.url;
    if (credit) credit.innerHTML = `<a href="${escapeHtml(photo.link)}" target="_blank" rel="noreferrer">📷 ${escapeHtml(photo.attribution)} · iNaturalist</a>`;
  });
}

function observePhotos(container) {
  const figures = container.querySelectorAll('.species-photo[data-state="idle"]');
  if (typeof IntersectionObserver === 'undefined') { figures.forEach(hydratePhoto); return; }
  photoObserver ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      photoObserver.unobserve(entry.target);
      hydratePhoto(entry.target);
    }
  }, { rootMargin: '200px 0px' });
  figures.forEach(figure => photoObserver.observe(figure));
}

function speciesCardHtml(sp, index, isLocked = false, isPro = false) {
  const size = /^\d/.test(sp.minSize) ? `📏 Mín. ${sp.minSize}` : `♻️ ${sp.minSize}`;
  const isRio = sp.waterType === 'rio';
  const envBadge = sp.alsoRio
    ? '<span class="species-env-badge is-both">🌊 Mar &amp; 🏞️ Água Doce</span>'
    : (isRio ? '<span class="species-env-badge is-rio">🏞️ Água Doce</span>' : '<span class="species-env-badge is-mar">🌊 Mar &amp; Costeira</span>');
  const tipLabel = isRio ? 'Dica de água doce:' : 'Dica de praia:';
  const lockClass = isLocked ? 'is-blurred-post is-blurred-species' : '';
  const lockAttrs = isLocked ? 'tabindex="0" role="button" data-pro-action="especies" aria-label="Espécie exclusiva para assinantes PRO. Clique para desbloquear o catálogo completo."' : '';
  const lockOverlayHtml = isLocked
    ? `
        <div class="blur-lock-overlay">
          <span class="blur-lock-pill"><span class="pro-lock-icon" aria-hidden="true">🔒</span> Conteúdo Exclusivo PRO</span>
          <span class="blur-lock-sub">Clique para desbloquear o feed completo · R$ 8,33/mês</span>
        </div>`
    : '';
  const baitsProClass = isPro ? 'is-pro-unlocked' : 'is-pro-blurred';
  const baitsAttrs = isPro ? '' : 'role="button" tabindex="0" data-pro-action="filtro_iscas" aria-label="Iscas recomendadas exclusivas do Clube PRO. Clique para desbloquear."';
  const baitsBadge = isPro ? '' : '<span class="bait-pro-badge" aria-hidden="true">🔒 PRO</span>';
  return `
      <article class="species-card card ${lockClass} ${sp.isDynamicGlobal ? 'is-global-api-card' : ''}" ${lockAttrs} style="--stagger:${Math.min(index, 8) * 55}ms">
        <div class="species-card-top">
          <div class="species-badges-left">
            ${envBadge}
            <span class="species-zone-badge">${sp.zoneLabel}</span>
          </div>
          <span class="species-size-badge" title="Tamanho mínimo recomendado para preservação">${size}</span>
        </div>
        <div class="species-card-head">
          <div class="species-card-title">
            <h3>${sp.name}</h3>
            <p class="species-scientific"><em>${sp.scientific}</em></p>
            <div class="species-baits ${baitsProClass}" ${baitsAttrs}>
              <small>ISCAS RECOMENDADAS ${baitsBadge}</small>
              <div class="species-bait-pills">
                ${sp.baits.map(b => `<span class="bait-pill">${b}</span>`).join('')}
              </div>
            </div>
          </div>
          <figure class="species-photo" data-state="idle" data-taxon="${escapeHtml(sp.photoTaxon || sp.scientific.split('·')[0].trim())}">
            <span class="species-photo-fallback">${FISH_FALLBACK_SVG}</span>
            <img alt="Foto de ${escapeHtml(sp.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
            <figcaption></figcaption>
          </figure>
        </div>
        <div class="species-specs">
          <div><small>ANZOL / MONTAGEM</small><strong>${sp.hook}</strong></div>
          <div><small>MELHOR MOMENTO</small><strong>${sp.bestTide}</strong></div>
        </div>
        <p class="species-tip">💡 <strong>${tipLabel}</strong> ${sp.tip}</p>
        ${lockOverlayHtml}
      </article>`;
}

/** Atualiza o catálogo de espécies para a região costeira do novo local de pesca. */
export function setSpeciesLocation(location) {
  speciesState.location = location || null;
  speciesState.region = coastalRegionFor(location) || 'all';
  renderSpeciesCatalog();
}

export function initSpeciesCatalogUI() {
  const container = $('#speciesCatalogGrid');
  const searchInput = $('#speciesSearchInput');
  const waterButtons = document.querySelectorAll('[data-water-filter]');
  const zoneButtons = document.querySelectorAll('[data-zone-filter]');
  const baitButtons = document.querySelectorAll('[data-bait-filter]');
  const countEl = $('#speciesCatalogCount');
  if (!container) return;

  renderSpeciesCatalog = () => {
    const region = speciesState.region || 'all';
    const regionInfo = COASTAL_REGIONS[region];
    const place = locationLabel(speciesState.location);
    const eyebrow = $('#speciesRegionEyebrow');
    if (eyebrow) {
      eyebrow.textContent = place ? `COSTA & ÁGUAS DOCES DE ${place.toUpperCase()}` : (regionInfo ? regionInfo.long.toUpperCase() : 'LITORAL & ÁGUAS DOCES DO BRASIL');
    }
    const note = $('#speciesRegionNote');
    if (note) {
      note.textContent = place
        ? `Espécies de mar, recifes, estuários e água doce na região de ${place}. Ao pesquisar pelo nome de uma espécie, a Busca Dinâmica Global também consulta a base científica mundial.`
        : (regionInfo ? `Mostrando espécies comuns no ${regionInfo.long}.` : 'Consulte onde cada peixe costuma encostar na praia ou na água doce, as iscas mais produtivas e o tamanho mínimo para pesca consciente.');
    }

    const localFiltered = filterSpeciesCatalog(SPECIES_CATALOG, {
      query: speciesState.query,
      water: speciesState.water,
      zone: speciesState.zone,
      bait: speciesState.bait,
      region
    });

    // Combina resultados locais com os da Busca Dinâmica Global (somente quando há pesquisa ativa por espécie)
    const qTrim = String(speciesState.query || '').trim();
    const seenSci = new Set(localFiltered.map(s => String(s.photoTaxon || s.scientific).toLowerCase()));
    const extraGlobal = qTrim.length >= 3
      ? (speciesState.dynamicResults || []).filter(g => {
          const sci = String(g.photoTaxon || g.scientific).toLowerCase();
          if (seenSci.has(sci)) return false;
          if (speciesState.water !== 'all' && g.waterType !== speciesState.water) return false;
          seenSci.add(sci);
          return true;
        })
      : [];

    const combined = [...localFiltered, ...extraGlobal];
    const isPro = isProMemberActive();

    if (countEl) {
      if (speciesState.searchingGlobal && qTrim.length >= 3) {
        countEl.textContent = `${combined.length} espécies · Buscando na base global…`;
      } else if (isPro) {
        countEl.textContent = `${combined.length} espécies da região listadas 👑 PRO`;
      } else {
        countEl.textContent = combined.length <= 5
          ? `${combined.length} espécies da região listadas`
          : `Mostrando 5 de ${combined.length} espécies liberadas · 🔒 Demais bloqueadas no Clube PRO`;
      }
    }
    if (!combined.length) {
      if (speciesState.searchingGlobal && qTrim.length >= 3) {
        container.innerHTML = `<p class="empty-note">🔎 Consultando base global de espécies para "<strong>${escapeHtml(qTrim)}</strong>" na região de ${escapeHtml(place || 'sua costa')}…</p>`;
        return;
      }
      container.innerHTML = `<p class="empty-note">Nenhuma espécie encontrada para este filtro na região de ${escapeHtml(place || 'sua costa')}. Tente limpar a busca ou alternar entre Mar e Água Doce.</p>`;
      return;
    }

    let cardsHtml = combined.map((sp, idx) => {
      const isLocked = !isPro && idx >= 5;
      return speciesCardHtml(sp, idx, isLocked, isPro);
    }).join('');

    if (!isPro && combined.length > 5) {
      cardsHtml += `
        <article class="feed-paywall-teaser card species-paywall-teaser" style="grid-column: 1 / -1;">
          <div class="feed-paywall-teaser-content">
            <div class="paywall-teaser-badge">
              <span class="teaser-crown-icon">👑</span>
              <span class="teaser-badge-text">CLUBE PESCADOR PRO · MERCADO PAGO</span>
              <span class="teaser-limit-pill">🔒 Limite gratuito (5 espécies liberadas)</span>
            </div>
            <h3 class="paywall-teaser-title">Desbloqueie o Catálogo Completo de Espécies</h3>
            <p class="paywall-teaser-desc">Aproveite todo o catálogo sem limites: veja centenas de peixes de mar e água doce, dicas completas de montagens, iscas ideais e segredos de pesca de cada praia e rio.</p>
            <div class="feed-paywall-teaser-actions">
              <button type="button" class="primary-button paywall-teaser-cta-btn" data-pro-action="especies">⚡ Desbloquear Catálogo Completo · R$ 8,33/mês</button>
            </div>
          </div>
        </article>
      `;
    }
    container.innerHTML = cardsHtml;
    observePhotos(container);
  };

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      speciesState.query = searchInput.value;
      const qTrim = String(speciesState.query || '').trim();
      clearTimeout(globalSearchDebounceTimer);
      if (qTrim.length < 3) {
        speciesState.dynamicResults = [];
        speciesState.searchingGlobal = false;
        renderSpeciesCatalog();
        return;
      }
      // Só dispara requisição externa na API se o usuário estiver pesquisando ativamente por uma espécie
      speciesState.searchingGlobal = true;
      renderSpeciesCatalog();
      globalSearchDebounceTimer = setTimeout(async () => {
        const currentQuery = String(speciesState.query || '').trim();
        if (currentQuery !== qTrim) return;
        const apiItems = await searchGlobalSpeciesAPI(qTrim, {
          region: speciesState.region || 'all',
          water: speciesState.water || 'all'
        });
        if (String(speciesState.query || '').trim() === qTrim) {
          speciesState.dynamicResults = apiItems;
          speciesState.searchingGlobal = false;
          renderSpeciesCatalog();
        }
      }, 360);
    });
  }
  waterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      speciesState.water = btn.dataset.waterFilter;
      waterButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderSpeciesCatalog();
    });
  });
  zoneButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      speciesState.zone = btn.dataset.zoneFilter;
      zoneButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderSpeciesCatalog();
    });
  });
  syncSpeciesBaitProState = () => {
    const isPro = isProMemberActive();
    const baitBadge = $('#speciesBaitProBadge');
    if (baitBadge) {
      baitBadge.textContent = isPro ? '👑 Por isca · PRO Ativo' : '🔒 Por isca · PRO';
      baitBadge.className = `bait-filter-pro-tag ${isPro ? 'is-pro-unlocked' : 'is-pro-locked'}`;
    }
    baitButtons.forEach(btn => {
      const filterVal = btn.dataset.baitFilter;
      if (filterVal === 'all') return;
      btn.classList.toggle('is-pro-locked-btn', !isPro);
      const lockIcon = btn.querySelector('.bait-lock-icon');
      if (lockIcon) {
        lockIcon.hidden = isPro;
      }
    });
    if (!isPro && speciesState.bait !== 'all') {
      speciesState.bait = 'all';
      baitButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.baitFilter === 'all')));
      renderSpeciesCatalog();
    }
  };

  baitButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetBait = btn.dataset.baitFilter;
      if (targetBait !== 'all' && !isProMemberActive()) {
        speciesState.bait = 'all';
        baitButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.baitFilter === 'all')));
        if (typeof window !== 'undefined' && typeof window.openProPaywallModal === 'function') {
          window.openProPaywallModal('filtro_iscas');
        }
        return;
      }
      speciesState.bait = targetBait;
      baitButtons.forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
      renderSpeciesCatalog();
    });
  });

  syncSpeciesBaitProState();

  setSpeciesLocation(speciesState.location || storedLocation() || { name: 'João Pessoa', admin1: 'Paraíba', country_code: 'BR', latitude: -7.115, longitude: -34.8631 });
}

if (typeof window !== 'undefined') {
  window.refreshProGatedFeatures = () => {
    if (lastSolunarTackleInput) {
      renderSolunarAndTackle(lastSolunarTackleInput);
    }
    syncSpeciesBaitProState();
    renderSpeciesCatalog();
  };
}

export function renderPreview(data) {
  const solunar = renderSolunarAndTackle({
    date: data.date,
    weather: data.weather,
    marine: data.marine,
    location: data.location,
    selectedDay: data.selectedDay || 0
  });
  renderCountdown(data.allDays, data.weather, data.selectDate, solunar);
  interactiveChart({ ...data, solunar });
  applyAdaptiveSeo({
    location: data.location,
    events: data.events || [],
    dateString: data.date || '',
    moonName: document.getElementById('moonName')?.textContent || ''
  });
  animateNumbers();
  if (!reduced()) {
    for (const node of document.querySelectorAll('#fishingWindows .window-card, #summaryCards .summary-item')) {
      if (typeof node.animate === 'function') {
        node.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 350, easing: 'ease-out' });
      }
    }
  }
  const strip = $('#dayStrip'), active = strip?.querySelector('.active');
  if (active && strip.scrollWidth > strip.clientWidth) {
    strip.scrollTo({ left: active.offsetLeft - strip.offsetLeft - (strip.clientWidth - active.clientWidth) / 2, behavior: reduced() ? 'instant' : 'smooth' });
  }
}

const resetHolo = card => {
  if (!card) return;
  card.style.setProperty('--tilt-x', '0deg');
  card.style.setProperty('--tilt-y', '0deg');
  card.style.setProperty('--holo-x', '50%');
  card.style.setProperty('--holo-y', '50%');
};

if (typeof document !== 'undefined') {
  document.addEventListener('pointermove', event => {
    if (reduced() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const card = event.target.closest('.spring-tide-window');
    if (!card) return;
    const box = card.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    card.style.setProperty('--holo-x', `${x * 100}%`);
    card.style.setProperty('--holo-y', `${y * 100}%`);
    card.style.setProperty('--tilt-x', `${(0.5 - y) * 9}deg`);
    card.style.setProperty('--tilt-y', `${(x - 0.5) * 11}deg`);
  });
  document.addEventListener('pointerout', event => {
    const card = event.target.closest('.spring-tide-window');
    if (card && !card.contains(event.relatedTarget)) resetHolo(card);
  });
  initSpeciesCatalogUI();
  initLegalModalsAndCookies();
  initPwaInstallExperience();
  initSinkersCarousel();
  initHooksCarousel();
  initLinesCarousel();
  initMobileBottomNav();
}


export function initLegalModalsAndCookies() {
  if (typeof document === 'undefined') return;

  const termsDialog = document.getElementById('termsDialog');
  const privacyDialog = document.getElementById('privacyDialog');
  const cookieBanner = document.getElementById('cookieConsentBanner');
  const acceptCookieBtn = document.getElementById('acceptAllCookiesBtn');

  // Check LGPD Cookie Consent
  let hasConsent = false;
  try {
    hasConsent = Boolean(localStorage.getItem('mare-certa-lgpd-consent-v1'));
  } catch {}
  if (cookieBanner && !hasConsent) {
    cookieBanner.hidden = false;
  }

  if (acceptCookieBtn && cookieBanner) {
    acceptCookieBtn.addEventListener('click', () => {
      try {
        localStorage.setItem('mare-certa-lgpd-consent-v1', Date.now().toString());
      } catch {}
      cookieBanner.classList.add('is-dismissing');
      setTimeout(() => {
        cookieBanner.hidden = true;
        cookieBanner.classList.remove('is-dismissing');
      }, 300);
    });
  }

  // Handle open buttons for Legal Modals
  document.querySelectorAll('[data-open-legal]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.preventDefault();
      const type = btn.dataset.openLegal;
      if (type === 'terms') {
        termsDialog?.showModal();
      } else if (type === 'privacy') {
        privacyDialog?.showModal();
      } else if (type === 'cookies') {
        if (cookieBanner) {
          cookieBanner.hidden = false;
          cookieBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
          privacyDialog?.showModal();
        }
      }
    });
  });

  // Close buttons
  document.getElementById('closeTermsDialog')?.addEventListener('click', () => termsDialog?.close());
  document.getElementById('termsAgreeBtn')?.addEventListener('click', () => termsDialog?.close());
  document.getElementById('closePrivacyDialog')?.addEventListener('click', () => privacyDialog?.close());
  document.getElementById('privacyAgreeBtn')?.addEventListener('click', () => privacyDialog?.close());
}

export function applyAdaptiveSeo({ location, events, dateString, moonName }) {
  if (typeof document === 'undefined' || !location) return null;

  const baseUrl =
    typeof window !== 'undefined' && window.location?.origin && !window.location.origin.includes('null')
      ? window.location.origin
      : 'https://horadamare.com.br';

  const useCleanPath =
    typeof window !== 'undefined' &&
    typeof window.location?.pathname === 'string' &&
    window.location.pathname.includes('/tabua-da-mare/');

  let effectiveEvents = events;
  const effectiveDate = dateString || new Date().toISOString().slice(0, 10);
  if ((!effectiveEvents || !effectiveEvents.length) && Number.isFinite(Number(location.latitude))) {
    try {
      const fallbackDay = generateAstronomicalTideDay(effectiveDate, Number(location.latitude), Number(location.longitude));
      effectiveEvents = fallbackDay?.events || [];
    } catch {}
  }

  const seo = buildAdaptiveSeoMetadata({
    location,
    events: effectiveEvents,
    dateString: effectiveDate,
    moonName,
    baseUrl,
    useCleanPath
  });

  // Update <title>
  document.title = seo.title;

  // Helper to update meta or link attributes
  const setAttr = (selector, attr, val) => {
    const el = document.querySelector(selector);
    if (el && val != null) el.setAttribute(attr, val);
  };

  setAttr('#dynamicSeoDescription', 'content', seo.description);
  setAttr('#dynamicSeoKeywords', 'content', seo.keywords);
  setAttr('#dynamicCanonicalLink', 'href', seo.canonicalUrl);

  // Open Graph
  setAttr('#ogTitle', 'content', seo.ogTitle);
  setAttr('#ogDescription', 'content', seo.ogDescription);
  setAttr('#ogUrl', 'content', seo.ogUrl);
  setAttr('#ogImage', 'content', seo.ogImage);
  setAttr('#ogImageAlt', 'content', seo.ogImageAlt);

  // Twitter Card
  setAttr('#twitterTitle', 'content', seo.twitterTitle);
  setAttr('#twitterDescription', 'content', seo.twitterDescription);
  setAttr('#twitterImage', 'content', seo.ogImage);

  // Geo Meta Tags
  setAttr('#geoRegion', 'content', seo.geoRegion);
  setAttr('#geoPlacename', 'content', seo.geoPlacename);
  setAttr('#geoPosition', 'content', seo.geoPosition);
  setAttr('#geoIcbm', 'content', seo.geoIcbm);

  // JSON-LD Structured Data
  const jsonLdEl = document.getElementById('dynamicJsonLd');
  if (jsonLdEl) {
    jsonLdEl.textContent = JSON.stringify(seo.jsonLd);
  }

  // Update Primary Hero H1 Kicker for Keyword Alignment
  const heroSeoH1 = document.getElementById('heroSeoH1');
  if (heroSeoH1) {
    heroSeoH1.textContent = seo.heading;
  }

  // Visible SEO Dynamic Block in Page
  const seoHeading = document.getElementById('seoDynamicLocationTitle');
  if (seoHeading) seoHeading.textContent = seo.heading;

  const seoText = document.getElementById('seoDynamicLocationText');
  if (seoText) seoText.textContent = seo.summaryParagraph;

  const dynamicContentWrap = document.getElementById('seoDynamicCityContent');
  if (dynamicContentWrap) {
    dynamicContentWrap.innerHTML = renderSeoCityDynamicBlocksHtml(seo);

    const printBtn = document.getElementById('btnPrintCityTideSheet');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          window.print();
        }
      });
    }

    const widgetBtn = document.getElementById('btnCopyCityWidgetCode');
    if (widgetBtn) {
      widgetBtn.addEventListener('click', async () => {
        const cleanUrl = `https://horadamare.com.br/tabua-da-mare/${encodeURIComponent(seo.slug)}/`;
        const embedCode = `<!-- Widget Oficial Hora da Maré (${seo.cityName}) -->\n<div style="max-width:420px;border:1px solid #174454;border-radius:14px;overflow:hidden;background:#061b2a;font-family:sans-serif;">\n  <iframe src="https://horadamare.com.br/?local=${encodeURIComponent(seo.slug)}&widget=1" width="100%" height="360" style="border:0;display:block;" loading="lazy" title="Tábua da Maré ${seo.cityName}"></iframe>\n  <div style="padding:8px 12px;text-align:center;background:#082233;font-size:12px;">\n    <a href="${cleanUrl}" target="_blank" rel="noopener" style="color:#4de1c1;text-decoration:none;font-weight:700;">⚓ Tábua da Maré em ${seo.cityName} (${seo.uf}) — Hora da Maré</a>\n  </div>\n</div>`;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(embedCode);
          }
          widgetBtn.textContent = '✓ Código do Widget Copiado!';
          setTimeout(() => {
            widgetBtn.textContent = '🔗 Copiar Widget Maré Ao Vivo (Embed)';
          }, 3000);
        } catch {
          window.prompt('Copie o código HTML do Widget abaixo:', embedCode);
        }
      });
    }
  }

  // Highlight active coastal spot pill in the SEO Directory & QuickBar
  document.querySelectorAll('[data-seo-spot-slug]').forEach(link => {
    const isCurrent = link.dataset.seoSpotSlug === seo.slug || link.dataset.seoSpotSlug === seo.citySlug;
    link.classList.toggle('is-active', isCurrent);
    if (isCurrent) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  return seo;
}

export function detectPwaPlatform(userAgent = '', maxTouchPoints = 0) {
  const ua = String(userAgent || '').toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && maxTouchPoints > 1);
  if (isIos) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function initPwaInstallExperience() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const headerBtn = document.getElementById('pwaHeaderInstallBtn');
  const smartBanner = document.getElementById('pwaSmartBanner');
  const bannerInstallBtn = document.getElementById('pwaBannerInstallBtn');
  const bannerDismissBtn = document.getElementById('pwaBannerDismissBtn');
  const dialog = document.getElementById('pwaInstallDialog');
  const closeDialogBtn = document.getElementById('closePwaInstallDialog');
  const doneDialogBtn = document.getElementById('pwaDialogDoneBtn');
  const nativeBox = document.getElementById('pwaNativePromptBox');
  const triggerNativeBtn = document.getElementById('pwaTriggerNativeBtn');

  let deferredInstallPrompt = null;

  const isStandalone = () =>
    Boolean(
      window.matchMedia?.('(display-mode: standalone)').matches ||
        window.navigator?.standalone === true
    );

  // If already running as installed standalone app, hide install prompts
  if (isStandalone()) {
    if (headerBtn) headerBtn.hidden = true;
    if (smartBanner) smartBanner.hidden = true;
    return;
  }

  // Detect current platform to highlight the right guide tab
  const currentPlat = detectPwaPlatform(window.navigator?.userAgent, window.navigator?.maxTouchPoints);

  const selectPlatformTab = plat => {
    document.querySelectorAll('[data-pwa-tab]').forEach(tab => {
      const active = tab.dataset.pwaTab === plat;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('[data-pwa-panel]').forEach(panel => {
      panel.hidden = panel.dataset.pwaPanel !== plat;
    });
  };

  selectPlatformTab(currentPlat);

  document.querySelectorAll('[data-pwa-tab]').forEach(tab => {
    tab.addEventListener('click', () => selectPlatformTab(tab.dataset.pwaTab));
  });

  // Check if user dismissed the Smart Banner recently (7 days cooldown)
  let bannerDismissed = false;
  try {
    const dismissedAt = Number(localStorage.getItem('mare-certa-pwa-banner-dismissed-v1') || 0);
    if (dismissedAt && Date.now() - dismissedAt < 7 * 86400000) {
      bannerDismissed = true;
    }
  } catch {}

  if (smartBanner && !bannerDismissed) {
    smartBanner.hidden = false;
  }

  if (bannerDismissBtn && smartBanner) {
    bannerDismissBtn.addEventListener('click', () => {
      try {
        localStorage.setItem('mare-certa-pwa-banner-dismissed-v1', String(Date.now()));
      } catch {}
      smartBanner.hidden = true;
    });
  }

  // Capture Android/Desktop native beforeinstallprompt
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (nativeBox) nativeBox.hidden = false;
    if (headerBtn) headerBtn.classList.add('is-ready-pulse');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (headerBtn) headerBtn.hidden = true;
    if (smartBanner) smartBanner.hidden = true;
    dialog?.close();
  });

  const triggerInstallFlow = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          deferredInstallPrompt = null;
          if (headerBtn) headerBtn.hidden = true;
          if (smartBanner) smartBanner.hidden = true;
          dialog?.close();
          return;
        }
      } catch {}
    }
    selectPlatformTab(currentPlat);
    dialog?.showModal();
  };

  headerBtn?.addEventListener('click', triggerInstallFlow);
  bannerInstallBtn?.addEventListener('click', triggerInstallFlow);
  triggerNativeBtn?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    try {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        deferredInstallPrompt = null;
        dialog?.close();
      }
    } catch {}
  });

  closeDialogBtn?.addEventListener('click', () => dialog?.close());
  doneDialogBtn?.addEventListener('click', () => dialog?.close());
}

function setupAccessibleCarousel(track, prevBtn, nextBtn, carouselLabel) {
  if (!track || !prevBtn || !nextBtn) return;
  track.tabIndex = 0;
  if (!track.getAttribute('aria-label')) {
    track.setAttribute('aria-label', carouselLabel || 'Carrossel náutico');
  }

  const updateButtonsState = () => {
    const isAtStart = track.scrollLeft <= 5;
    const isAtEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
    prevBtn.disabled = isAtStart;
    prevBtn.setAttribute('aria-disabled', String(isAtStart));
    nextBtn.disabled = isAtEnd;
    nextBtn.setAttribute('aria-disabled', String(isAtEnd));
  };

  prevBtn.addEventListener('click', () => {
    track.scrollBy({ left: -300, behavior: 'smooth' });
    setTimeout(updateButtonsState, 350);
  });
  nextBtn.addEventListener('click', () => {
    track.scrollBy({ left: 300, behavior: 'smooth' });
    setTimeout(updateButtonsState, 350);
  });

  track.addEventListener('scroll', updateButtonsState, { passive: true });
  track.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      track.scrollBy({ left: -300, behavior: 'smooth' });
      setTimeout(updateButtonsState, 350);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      track.scrollBy({ left: 300, behavior: 'smooth' });
      setTimeout(updateButtonsState, 350);
    }
  });

  updateButtonsState();
}

export function initSinkersCarousel() {
  if (typeof document === 'undefined') return;
  const track = document.getElementById('sinkersCarouselTrack');
  const prevBtn = document.getElementById('sinkersPrevBtn');
  const nextBtn = document.getElementById('sinkersNextBtn');
  setupAccessibleCarousel(track, prevBtn, nextBtn, 'Guia técnico de chumbadas para pesca de praia');
}

export function initHooksCarousel() {
  if (typeof document === 'undefined') return;
  const track = document.getElementById('hooksCarouselTrack');
  const prevBtn = document.getElementById('hooksPrevBtn');
  const nextBtn = document.getElementById('hooksNextBtn');
  setupAccessibleCarousel(track, prevBtn, nextBtn, 'Guia técnico de anzóis marítimos e solares');
}

export function initLinesCarousel() {
  if (typeof document === 'undefined') return;
  const track = document.getElementById('linesCarouselTrack');
  const prevBtn = document.getElementById('linesPrevBtn');
  const nextBtn = document.getElementById('linesNextBtn');
  setupAccessibleCarousel(track, prevBtn, nextBtn, 'Guia técnico de linhas e chicotes');
}

export function initMobileBottomNav() {
  if (typeof document === 'undefined') return;
  const bottomNav = document.getElementById('mobileBottomNav');
  const navButtons = bottomNav ? Array.from(bottomNav.querySelectorAll('[data-bottom-tab]')) : [];

  if (bottomNav && navButtons.length) {
    const tabMap = new Map();
    for (const btn of navButtons) {
      const name = btn.dataset.bottomTab;
      const sourceTab = document.getElementById(`${name}Tab`);
      if (!sourceTab) {
        btn.hidden = true;
        continue;
      }
      tabMap.set(name, { btn, sourceTab });
      btn.addEventListener('click', () => {
        sourceTab.click();
        if (typeof window !== 'undefined' && window.scrollY > 40) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }

    const syncActiveTab = () => {
      let activeName = 'forecast';
      for (const [name, { sourceTab }] of tabMap) {
        if (sourceTab.getAttribute('aria-selected') === 'true') {
          activeName = name;
          break;
        }
      }
      for (const [name, { btn }] of tabMap) {
        const isActive = name === activeName;
        btn.classList.toggle('is-active', isActive);
        if (isActive) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
      }
    };

    syncActiveTab();

    if (typeof MutationObserver !== 'undefined') {
      const tabObserver = new MutationObserver(syncActiveTab);
      for (const { sourceTab } of tabMap.values()) {
        tabObserver.observe(sourceTab, { attributes: true, attributeFilter: ['aria-selected'] });
      }
    }

    // Espelha o contador de notificações da aba Ranking no botão central
    const rankingTabBadge = document.getElementById('rankingTabBadge');
    const mobileRankingBadge = document.getElementById('mobileRankingBadge');
    if (rankingTabBadge && mobileRankingBadge) {
      const syncRankingBadge = () => {
        const count = (rankingTabBadge.textContent || '').trim();
        const visible = !rankingTabBadge.hidden && count !== '' && count !== '0';
        mobileRankingBadge.textContent = count || '0';
        mobileRankingBadge.hidden = !visible;
      };
      syncRankingBadge();
      if (typeof MutationObserver !== 'undefined') {
        const badgeObserver = new MutationObserver(syncRankingBadge);
        badgeObserver.observe(rankingTabBadge, {
          attributes: true,
          attributeFilter: ['hidden'],
          childList: true,
          characterData: true,
          subtree: true
        });
      }
    }
  }

  // Sincroniza botão compacto de Conta / Perfil no header mobile com o #accountButton oficial
  const mobileAccBtn = document.getElementById('mobileAccountBtn');
  const mobileAccLabel = document.getElementById('mobileAccountLabel');
  const mobileAccProDot = document.getElementById('mobileAccountProDot');
  const sourceAccBtn = document.getElementById('accountButton');

  if (mobileAccBtn && sourceAccBtn) {
    mobileAccBtn.addEventListener('click', () => {
      sourceAccBtn.click();
    });

    const syncAccountButton = () => {
      const rawText = (sourceAccBtn.textContent || '').trim();
      const loggedOut = !rawText || /^entrar\s*\/?\s*cadastrar$/i.test(rawText);
      const isPro = !loggedOut && typeof window !== 'undefined' && typeof window.isUserPro === 'function' && Boolean(window.isUserPro());

      mobileAccBtn.classList.toggle('is-logged-in', !loggedOut);
      mobileAccBtn.classList.toggle('is-pro', isPro);

      if (mobileAccLabel) {
        if (loggedOut) {
          mobileAccLabel.textContent = 'Entrar';
        } else {
          const firstName = rawText.split(/\s+/)[0] || 'Perfil';
          mobileAccLabel.textContent = firstName;
        }
      }
      if (mobileAccProDot) {
        mobileAccProDot.hidden = !isPro;
      }
      mobileAccBtn.setAttribute(
        'aria-label',
        loggedOut ? 'Entrar ou cadastrar conta' : `Perfil de ${rawText}${isPro ? ' (Clube PRO)' : ''}`
      );
      mobileAccBtn.title = loggedOut ? 'Entrar / cadastrar' : `${rawText}${isPro ? ' · PRO' : ''}`;
    };

    syncAccountButton();

    if (typeof MutationObserver !== 'undefined') {
      const accObserver = new MutationObserver(syncAccountButton);
      accObserver.observe(sourceAccBtn, { childList: true, characterData: true, subtree: true });
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('mare-certa:pro-changed', syncAccountButton);
      window.addEventListener('storage', syncAccountButton);
    }
  }
}

