import { fishingWindow } from '../tide-model.js';
import {
  BRAZIL_HARBORS,
  findNearestBrazilianHarbor,
  parseTabuaMareResponse,
  buildHarborTideDay,
  fetchBrazilianHarborTides
} from './brazil-tides-api.js';
export {
  BRAZIL_HARBORS,
  findNearestBrazilianHarbor,
  parseTabuaMareResponse,
  buildHarborTideDay,
  fetchBrazilianHarborTides
};

export const forecastNow = (now, offset) => new Date(now + offset * 1000).toISOString().slice(0, 16);

export function forecastDays(weather, now = Date.now()) {
  const today = forecastNow(now, weather.utc_offset_seconds || 0).slice(0, 10);
  const indices = weather.daily.time.map((date, i) => date >= today ? i : -1).filter(i => i >= 0).slice(0, 7);
  return { ...weather, daily: Object.fromEntries(Object.entries(weather.daily).map(([key, values]) => [key, Array.isArray(values) ? indices.map(i => values[i]) : values])) };
}
const toEpoch = (date, hour, offset) => Date.parse(`${date}T${hour}:00Z`) - offset * 1000;

export function nextFishingWindow(days, offset = 0, now = Date.now()) {
  const windows = days.flatMap(day => (day.events || []).filter(event => event.type === 'high').map(event => {
    const window = fishingWindow(event);
    return {
      ...window,
      start: toEpoch(window.startDate, window.startHour, offset),
      end: toEpoch(window.endDate, window.endHour, offset),
      peakLevel: event.level,
      isSolunar: !!event.isSolunar,
      solunarType: event.solunarType,
      label: event.label
    };
  })).sort((a, b) => a.start - b.start);
  const next = windows.find(window => window.end > now);
  if (!next) return null;
  const active = next.start <= now;
  const totalDuration = Math.max(1, next.end - next.start);
  const progress = active ? Math.min(100, Math.max(0, Math.round((now - next.start) / totalDuration * 100))) : 0;
  return { ...next, active, progress };
}

export function generateAstronomicalTideDay(date, moonPhase = 0, longitude = -34.86, latitude = 0) {
  const solunar = solunarPeriods(date, moonPhase, longitude);
  const lunitidalLag = 90;
  const majorCenters = (solunar.majors || []).map(m => m.centerMin);
  const t1 = majorCenters.length > 0 ? (majorCenters[0] + lunitidalLag) % 1440 : 360;
  const t2 = majorCenters.length > 1 ? (majorCenters[1] + lunitidalLag) % 1440 : (t1 + 745) % 1440;

  const phaseNorm = Number.isFinite(moonPhase) ? (((moonPhase % 1) + 1) % 1) : 0;
  const springFactor = Math.abs(Math.cos(2 * Math.PI * phaseNorm));
  const amplitude = +(0.85 + springFactor * 1.25).toFixed(2);
  const meanSeaLevel = 1.35;

  const high1Min = Math.min(t1, t2);
  const high2Min = Math.max(t1, t2);
  const low1Min = (high1Min + 372) % 1440;
  const low2Min = (high2Min + 372) % 1440;

  const fmtMin = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
  const rawEvents = [
    { min: high1Min, hour: fmtMin(high1Min), level: +(meanSeaLevel + amplitude / 2).toFixed(2), type: 'high' },
    { min: high2Min, hour: fmtMin(high2Min), level: +(meanSeaLevel + amplitude / 2).toFixed(2), type: 'high' },
    { min: low1Min, hour: fmtMin(low1Min), level: +(meanSeaLevel - amplitude / 2).toFixed(2), type: 'low' },
    { min: low2Min, hour: fmtMin(low2Min), level: +(meanSeaLevel - amplitude / 2).toFixed(2), type: 'low' }
  ].sort((a, b) => a.min - b.min);

  const events = rawEvents.map(e => ({
    time: `${date}T${e.hour}`,
    hour: e.hour,
    level: e.level,
    type: e.type,
    astronomical: true
  }));

  const points = [];
  for (let h = 0; h < 24; h++) {
    const minOfDay = h * 60;
    const phaseRad = ((minOfDay - high1Min) / 745.2) * 2 * Math.PI;
    const level = +(meanSeaLevel + (amplitude / 2) * Math.cos(phaseRad)).toFixed(2);
    const time = `${date}T${String(h).padStart(2, '0')}:00`;
    points.push({
      time,
      hour: `${String(h).padStart(2, '0')}:00`,
      level,
      astronomical: true
    });
  }

  return {
    date,
    points,
    events,
    astronomical: true,
    available: true,
    source: 'Estimativa Astronômica Global (M2 / Ciclo Lunar)'
  };
}

export function generateFreshwaterDay(date, moonPhase = 0, longitude = -34.86, hourlyWeather = null) {
  const solunar = solunarPeriods(date, moonPhase, longitude);
  const events = [
    ...solunar.majors.map(m => ({
      time: `${date}T${m.endHour}`,
      hour: m.startHour,
      startHour: m.startHour,
      endHour: m.endHour,
      level: 1.0,
      type: 'high',
      isSolunar: true,
      solunarType: 'major',
      label: m.label
    })),
    ...solunar.minors.map(m => ({
      time: `${date}T${m.endHour}`,
      hour: m.startHour,
      startHour: m.startHour,
      endHour: m.endHour,
      level: 0.6,
      type: 'low',
      isSolunar: true,
      solunarType: 'minor',
      label: m.label
    }))
  ].sort((a, b) => a.hour.localeCompare(b.hour));

  const points = [];
  for (let h = 0; h < 24; h++) {
    const minOfDay = h * 60;
    let maxScore = 0.25;
    for (const m of solunar.majors) {
      const diff = Math.min(Math.abs(minOfDay - m.centerMin), 1440 - Math.abs(minOfDay - m.centerMin));
      if (diff <= 90) {
        const s = 0.25 + 0.75 * Math.cos((diff / 90) * (Math.PI / 2));
        if (s > maxScore) maxScore = s;
      }
    }
    for (const m of solunar.minors) {
      const diff = Math.min(Math.abs(minOfDay - m.centerMin), 1440 - Math.abs(minOfDay - m.centerMin));
      if (diff <= 60) {
        const s = 0.25 + 0.45 * Math.cos((diff / 60) * (Math.PI / 2));
        if (s > maxScore) maxScore = s;
      }
    }
    const time = `${date}T${String(h).padStart(2, '0')}:00`;
    points.push({
      time,
      hour: `${String(h).padStart(2, '0')}:00`,
      level: +maxScore.toFixed(2),
      isSolunar: true
    });
  }

  return {
    date,
    points,
    events,
    isFreshwater: true,
    available: true,
    source: 'Ciclo Solunar (Água Doce / Represas / Rios)'
  };
}

export function countdownText(milliseconds) {
  const minutes = Math.max(1, Math.ceil(milliseconds / 60000));
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60), rest = minutes % 60;
  return [days ? `${days}d` : '', hours ? `${hours}h` : '', rest ? `${String(rest).padStart(hours || days ? 2 : 1, '0')}min` : ''].filter(Boolean).join(' ');
}

export function dayWindowRange(event, date) {
  const window = fishingWindow(event);
  if (window.startDate > date || window.endDate < date) return null;
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return { start: window.startDate < date ? 0 : minutes(window.startHour), end: window.endDate > date ? 1440 : minutes(window.endHour) };
}

const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();
export function filterCaptures(entries, { species = '', location = '', from = '', to = '' } = {}) {
  return entries.filter(([, capture]) => normalize(capture.species).includes(normalize(species)) && normalize(capture.location).includes(normalize(location)) && (!from || capture.date >= from) && (!to || capture.date <= to));
}

export const PRESET_SPOTS = [
  { id: 'jp-bessa', name: 'Praia do Bessa', admin1: 'João Pessoa, PB', country_code: 'BR', latitude: -7.0633, longitude: -34.8428 },
  { id: 'cabedelo-intermares', name: 'Intermares', admin1: 'Cabedelo, PB', country_code: 'BR', latitude: -7.0319, longitude: -34.8375 },
  { id: 'jp-centro', name: 'João Pessoa', admin1: 'Paraíba', country_code: 'BR', latitude: -7.115, longitude: -34.8631 },
  { id: 'rj-copacabana', name: 'Rio de Janeiro', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9064, longitude: -43.1822 },
  { id: 'rj-arraial', name: 'Arraial do Cabo', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9661, longitude: -42.0278 },
  { id: 'natal-ponta-negra', name: 'Ponta Negra', admin1: 'Natal, RN', country_code: 'BR', latitude: -5.8811, longitude: -35.1669 },
  { id: 'recife-boa-viagem', name: 'Boa Viagem', admin1: 'Recife, PE', country_code: 'BR', latitude: -8.1189, longitude: -34.8961 },
  { id: 'sp-santos', name: 'Santos', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.9618, longitude: -46.3322 },
  { id: 'ba-salvador', name: 'Salvador', admin1: 'Bahia, BA', country_code: 'BR', latitude: -12.9714, longitude: -38.5014 },
  { id: 'pe-porto-galinhas', name: 'Porto de Galinhas', admin1: 'Ipojuca, PE', country_code: 'BR', latitude: -8.5058, longitude: -35.0003 },
  { id: 'al-maragogi', name: 'Maragogi', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.0122, longitude: -35.2225 },
  { id: 'al-maceio', name: 'Maceió', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.6658, longitude: -35.735 },
  { id: 'es-vitoria', name: 'Vitória', admin1: 'Espírito Santo, ES', country_code: 'BR', latitude: -20.3222, longitude: -40.3375 }
];

const fmtMinutes = totalMin => {
  const m = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
};

export function solunarPeriods(dateString, moonPhase = 0, longitude = -34.8631) {
  const phase = Number.isFinite(moonPhase) ? ((moonPhase % 1) + 1) % 1 : 0;
  // Lunar upper transit shifts ~50 min later each day across the synodic cycle from solar noon (~12:00 local)
  const lonOffsetMin = ((longitude + 45) * -4) * 0.15;
  const upperTransitMin = ((720 + phase * 1440 + lonOffsetMin) % 1440 + 1440) % 1440;
  const lowerTransitMin = (upperTransitMin + 722) % 1440;
  const moonriseMin = (upperTransitMin - 372 + 1440) % 1440;
  const moonsetMin = (upperTransitMin + 372) % 1440;

  const makePeriod = (center, halfSpan, type, label) => {
    const startMin = ((Math.round(center - halfSpan) % 1440) + 1440) % 1440;
    const endMin = ((Math.round(center + halfSpan) % 1440) + 1440) % 1440;
    return {
      type,
      label,
      startHour: fmtMinutes(startMin),
      endHour: fmtMinutes(endMin),
      centerMin: Math.round(center),
      startMin,
      endMin
    };
  };

  const majors = [
    makePeriod(upperTransitMin, 60, 'major', 'Maior · Trânsito Lunar Superior'),
    makePeriod(lowerTransitMin, 60, 'major', 'Maior · Trânsito Lunar Inferior')
  ].sort((a, b) => a.startMin - b.startMin);

  const minors = [
    makePeriod(moonriseMin, 30, 'minor', 'Menor · Nascer da Lua'),
    makePeriod(moonsetMin, 30, 'minor', 'Menor · Pôr da Lua')
  ].sort((a, b) => a.startMin - b.startMin);

  // Solunar intensity peaks near New Moon (0 / 1) and Full Moon (0.5)
  const syzygyAlignment = Math.abs(Math.cos(2 * Math.PI * phase));
  const score = Math.round(52 + syzygyAlignment * 46);
  const rating = score >= 88 ? 'Altíssima (Sizígia)' : score >= 74 ? 'Muito Alta' : score >= 62 ? 'Boa Atividade' : 'Moderada';

  return { date: dateString, phase, score, rating, majors, minors };
}

export function checkSolunarSync(windowObj, solunar) {
  if (!windowObj || !solunar) return null;
  const toMin = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  const wStart = toMin(windowObj.startHour);
  const wEnd = toMin(windowObj.endHour);
  const overlaps = (pStart, pEnd) => {
    const check = (a1, a2, b1, b2) => Math.max(a1, b1) <= Math.min(a2, b2);
    const wIntervals = wEnd >= wStart ? [[wStart, wEnd]] : [[wStart, 1440], [0, wEnd]];
    const pIntervals = pEnd >= pStart ? [[pStart, pEnd]] : [[pStart, 1440], [0, pEnd]];
    return wIntervals.some(([a1, a2]) => pIntervals.some(([b1, b2]) => check(a1, a2, b1, b2)));
  };

  for (const m of solunar.majors) {
    if (overlaps(m.startMin, m.endMin)) {
      return { type: 'major', badge: 'Hora de Ouro · Pico Solunar Maior', period: `${m.startHour}–${m.endHour}` };
    }
  }
  for (const m of solunar.minors) {
    if (overlaps(m.startMin, m.endMin)) {
      return { type: 'minor', badge: 'Sincronia Solunar Menor', period: `${m.startHour}–${m.endHour}` };
    }
  }
  return null;
}

/**
 * Calcula a pontuação de instabilidade CAPE (J/kg) para o risco de raios.
 * - < 300 J/kg: 0 pontos (Atmosfera estável, corrente ascendente < 24 m/s)
 * - 300 a 999 J/kg: 1 ponto (Instabilidade fraca, 24 a 45 m/s)
 * - 1000 a 1999 J/kg: 2 pontos (Instabilidade moderada, 45 a 63 m/s)
 * - 2000 a 3499 J/kg: 3 pontos (Instabilidade forte, 63 a 84 m/s)
 * - >= 3500 J/kg: 4 pontos (Instabilidade extrema, > 84 m/s)
 *
 * @param {number} cape
 * @returns {number}
 */
export function calculateCapePoints(cape) {
  const c = Number(cape) || 0;
  if (c < 300) return 0;
  if (c < 1000) return 1;
  if (c < 2000) return 2;
  if (c < 3500) return 3;
  return 4;
}

/**
 * Calcula a pontuação do código meteorológico WMO (ww) para o risco de raios.
 * - Sem código convectivo (0, 1, 2, 3, etc.): 0 pontos
 * - 25 a 27, 51 a 65, 80 a 82 (Pancadas de chuva / nuvem convectiva): 1 ponto
 * - 17, 29, 91 a 94 (Trovão ouvido / trovoada na última hora / leve): 3 pontos
 * - 95, 97 (Trovoada ativa leve/moderada ou forte): 4 pontos
 * - 96, 99 (Trovoada ativa com granizo): 5 pontos
 *
 * @param {number} code
 * @returns {number}
 */
export function calculateWmoPoints(code) {
  const c = Number(code) || 0;
  if ([96, 99].includes(c)) return 5;
  if ([95, 97].includes(c)) return 4;
  if ([17, 29, 91, 92, 93, 94].includes(c)) return 3;
  if ([25, 26, 27, 61, 63, 65, 80, 81, 82].includes(c)) return 1;
  // 51, 53, 55 (chuvisco/garoa) e 0, 1, 2, 3 são convecção rasa ou estável: 0 pontos para raios
  return 0;
}

/**
 * Calcula o bônus de exposição de varas de pesca de carbono (B_carbono).
 * O carbono conduz eletricidade e o pescador é o ponto mais alto na praia (para-raios natural).
 * No litoral tropical (ex: Nordeste), CAPE de 1000 a 1999 J/kg em dia de sol/céu limpo é
 * rotineiro pela temperatura da água do mar (29.5°C) e mantido estável por inversão térmica dos alísios.
 * Portanto, o bônus só é acionado se houver convecção/chuva real (P_WMO >= 1) OU
 * se a energia acumulada atingir nível severo capaz de ruptura súbita (CAPE >= 2000 J/kg).
 *
 * @param {number} pCape
 * @param {number} pWmo
 * @param {number} cape
 * @returns {number} 0 ou 1
 */
export function calculateCarbonBonus(pCape, pWmo, cape) {
  return (pWmo >= 1 || (Number(cape) || 0) >= 2000) ? 1 : 0;
}

/**
 * Calcula o score unificado de risco de raios para pesca com varas de carbono:
 * Score = P_CAPE + P_WMO + B_carbono
 *
 * Aplica regras físicas mandatórias:
 * 1. Convecção rasa (chuvisco/garoa WMO 51, 53, 55) é incompatível com eletrificação profunda (score 0).
 * 2. Inibição Convectiva (|CIN| > 50 J/kg) atua como barreira estável bloqueando convecção profunda,
 *    salvo se trovoada já estiver ativa (WMO 95+).
 *
 * @param {number} cape
 * @param {number} code
 * @param {number|null} [cin=null]
 * @returns {{ score: number, pCape: number, pWmo: number, bCarbono: number, blockedReason: string|null }}
 */
export function calculateLightningRiskScore(cape, code, cin = null) {
  const c = Number(code) || 0;
  const capeVal = Number(cape) || 0;
  const cinVal = cin !== null && Number.isFinite(Number(cin)) ? Math.abs(Number(cin)) : null;

  // VETO ABSOLUTO DETERMINÍSTICO:
  // A família do chuvisco/garoa (WMO 51, 53, 55) é composta exclusivamente por nuvens quentes estratiformes (< 2000 m).
  // São fisicamente incapazes de produzir eletrificação e raios.
  // O risco é forçado a ZERO (NULO) imediatamente, ignorando qualquer valor de CAPE.
  if ([51, 53, 55].includes(c)) {
    return { score: 0, pCape: 0, pWmo: 0, bCarbono: 0, blockedReason: 'shallow_convection' };
  }

  // Barreira de inversão (|CIN| > 50 J/kg) bloqueia convecção profunda, salvo tempestade ativa (WMO 95+)
  if (cinVal !== null && cinVal > 50 && ![95, 96, 97, 99].includes(c)) {
    return { score: 0, pCape: 0, pWmo: 0, bCarbono: 0, blockedReason: 'capped_energy' };
  }

  const pCape = calculateCapePoints(capeVal);
  const pWmo = calculateWmoPoints(c);
  const bCarbono = calculateCarbonBonus(pCape, pWmo, capeVal);
  return {
    score: pCape + pWmo + bCarbono,
    pCape,
    pWmo,
    bCarbono,
    blockedReason: null
  };
}

/**
 * Avalia o Índice de Risco de Raios com base na fórmula de segurança física calibrada:
 * - WMO 51, 53, 55 (Garoa/Chuvisco) -> Card Normal (Verde/Azul) com chip 👁️ Observação (sem J/kg)
 * - |CIN| > 50 J/kg com CAPE alto -> Card Normal (Verde/Azul) com chip 👁️ ⚡ Energia bloqueada (sem J/kg)
 * - Instabilidade real desbloqueada (|CIN| <= 50, WMO 61+, 80+) -> Card Laranja (Possibilidade isolada de raios)
 * - Trovoada ativa (WMO 95/97) -> Card Vermelho (ALTO - Risco de vida)
 * - Trovoada severa ou granizo (WMO 96/99 ou CAPE >= 2500) -> Card Zebrado (PESCA INTERDITADA)
 *
 * @param {Object} window - Janela de pesca
 * @param {Object} weather - Dados meteorológicos do Open-Meteo
 * @returns {{ level: 'baixo'|'medio'|'alto'|'altissimo', label: string, tone: string, hasThunder: boolean, isOrange: boolean, isInterdicted: boolean, isObservation?: boolean, observationType?: string, observationIcon?: string, observationText?: string, showCapeMetric?: boolean, maxCape: number, minCape: number, capeSamples: number[], effectiveCin?: number|null, maxProb: number, effectiveCode: number, pCape: number, pWmo: number, bCarbono: number, score: number }}
 */
export function getLightningRiskIndex(window, weather) {
  if (typeof globalThis !== 'undefined' && typeof globalThis.location !== 'undefined') {
    try {
      const search = new URLSearchParams(globalThis.location.search);
      const paramVal = (search.get('raios') || search.get('trovoada') || search.get('lightning') || search.get('cape') || '').toLowerCase().trim();
      const hasParam = search.has('trovoada') || search.has('raios') || search.has('lightning') || search.has('cape');
      if (hasParam) {
        if (paramVal === 'garoa' || paramVal === 'chuvisco' || paramVal === 'rasa') {
          return {
            level: 'baixo',
            label: 'Convecção rasa · Garoa',
            tone: 'safe',
            hasThunder: false,
            isOrange: false,
            isInterdicted: false,
            isObservation: true,
            observationType: 'shallow_convection',
            observationIcon: '🌦️',
            observationText: 'Convecção rasa: Garoa passageira. Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.',
            showCapeMetric: false,
            maxCape: 1580,
            minCape: 1450,
            capeSamples: [1450, 1580],
            effectiveCin: 4,
            maxPrecip: 0.2,
            maxProb: 40,
            effectiveCode: 53,
            pCape: 0,
            pWmo: 0,
            bCarbono: 0,
            score: 0
          };
        }
        if (paramVal === 'cin' || paramVal === 'bloqueado' || paramVal === 'inversao' || paramVal === 'represada') {
          return {
            level: 'baixo',
            label: 'Energia bloqueada por inversão',
            tone: 'safe',
            hasThunder: false,
            isOrange: false,
            isInterdicted: false,
            isObservation: true,
            observationType: 'capped_energy',
            observationIcon: '⛅ ⚡',
            observationText: 'Energia bloqueada (|CIN| > 50 J/kg). Nuvens contidas pela brisa. Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.',
            showCapeMetric: false,
            maxCape: 1550,
            minCape: 1450,
            capeSamples: [1450, 1550],
            effectiveCin: 75,
            maxProb: 20,
            effectiveCode: 2,
            pCape: 0,
            pWmo: 0,
            bCarbono: 0,
            score: 0
          };
        }
        if (paramVal === 'interditado' || paramVal === 'altissimo' || paramVal === 'extremo' || paramVal === 'critico' || Number(paramVal) >= 2400) {
          const c = Number(paramVal) >= 2400 ? Number(paramVal) : 2680;
          const pCape = calculateCapePoints(c);
          const pWmo = 5;
          const bCarbono = 1;
          const score = pCape + pWmo + bCarbono;
          return {
            level: 'altissimo',
            label: 'PESCA INTERDITADA · RISCO DE VIDA',
            tone: 'extreme',
            hasThunder: true,
            isOrange: false,
            isInterdicted: true,
            isObservation: false,
            showCapeMetric: true,
            maxCape: c,
            minCape: Math.round(c * 0.9),
            capeSamples: [Math.round(c * 0.9), c],
            effectiveCin: 15,
            maxProb: 95,
            effectiveCode: 96,
            pCape,
            pWmo,
            bCarbono,
            score
          };
        }
        if (paramVal === 'laranja' || paramVal === 'medio' || paramVal === 'moderado' || (Number(paramVal) >= 310 && Number(paramVal) < 625)) {
          const c = Number(paramVal) >= 310 ? Number(paramVal) : 1100;
          const pCape = calculateCapePoints(c);
          const pWmo = 1;
          const bCarbono = 1;
          const score = pCape + pWmo + bCarbono;
          return {
            level: 'medio',
            label: 'Possibilidade isolada de raios',
            tone: 'warning',
            hasThunder: false,
            isOrange: true,
            isInterdicted: false,
            isObservation: false,
            showCapeMetric: true,
            maxCape: c,
            minCape: Math.round(c * 0.85),
            capeSamples: [Math.round(c * 0.85), c],
            effectiveCin: 20,
            maxProb: 40,
            effectiveCode: 81,
            pCape,
            pWmo,
            bCarbono,
            score
          };
        }
        if (paramVal === 'baixo' || paramVal === 'seguro' || paramVal === 'normal' || (Number(paramVal) >= 0 && Number(paramVal) < 310)) {
          const c = Number(paramVal) >= 0 ? Number(paramVal) : 140;
          const pCape = calculateCapePoints(c);
          const pWmo = 0;
          const bCarbono = 0;
          const score = pCape + pWmo + bCarbono;
          return {
            level: 'baixo',
            label: 'Baixo',
            tone: 'safe',
            hasThunder: false,
            isOrange: false,
            isInterdicted: false,
            isObservation: false,
            showCapeMetric: false,
            maxCape: c,
            minCape: c,
            capeSamples: [c],
            effectiveCin: 0,
            maxProb: 10,
            effectiveCode: 0,
            pCape,
            pWmo,
            bCarbono,
            score
          };
        }
        // Padrão de ?trovoada ou 'alto'/'vermelho' ou 625-2399
        const c = Number(paramVal) >= 625 ? Number(paramVal) : 1400;
        const pCape = calculateCapePoints(c);
        const pWmo = 4;
        const bCarbono = 1;
        const score = pCape + pWmo + bCarbono;
        return {
          level: 'alto',
          label: 'ALTO - Risco de vida',
          tone: 'danger',
          hasThunder: true,
          isOrange: false,
          isInterdicted: false,
          isObservation: false,
          showCapeMetric: true,
          maxCape: c,
          minCape: Math.round(c * 0.8),
          capeSamples: [Math.round(c * 0.8), c],
          effectiveCin: 10,
          maxProb: 75,
          effectiveCode: 95,
          pCape,
          pWmo,
          bCarbono,
          score
        };
      }
    } catch {}
  }

  if (!window || !weather) {
    return {
      level: 'baixo',
      label: 'Baixo',
      tone: 'safe',
      hasThunder: false,
      isOrange: false,
      isInterdicted: false,
      isObservation: false,
      showCapeMetric: false,
      maxCape: 0,
      minCape: 0,
      capeSamples: [],
      effectiveCin: null,
      maxPrecip: 0,
      maxProb: 0,
      effectiveCode: 0,
      pCape: 0,
      pWmo: 0,
      bCarbono: 0,
      score: 0
    };
  }

  const start = (window.startDate && window.startHour)
    ? `${window.startDate}T${window.startHour}`
    : (typeof window.start === 'string' ? window.start : '');
  const end = (window.endDate && window.endHour)
    ? `${window.endDate}T${window.endHour}`
    : (typeof window.end === 'string' ? window.end : '');
  const startDate = window.startDate || (start ? start.slice(0, 10) : '') || window.date || '';
  const endDate = window.endDate || (end ? end.slice(0, 10) : '') || startDate;

  // 1. Amostras horárias dentro do intervalo da janela
  const times = weather.hourly?.time || [];
  const codes = weather.hourly?.weather_code || [];
  const capes = weather.hourly?.cape || [];
  const cins = weather.hourly?.convective_inhibition || weather.hourly?.cin || [];
  const probs = weather.hourly?.precipitation_probability || [];
  const precips = weather.hourly?.precipitation || [];

  const capeSamples = [];
  const cinSamples = [];
  let windowMaxCape = 0;
  let windowMinCape = Infinity;
  let windowMaxProb = 0;
  let windowMaxCode = 0;
  let windowMaxPrecip = 0;
  let windowHasRain = false;
  let windowSampleCount = 0;

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (start && end && t >= start && t <= end) {
      windowSampleCount++;
      const c = codes[i] || 0;
      const curPts = calculateWmoPoints(c);
      const maxPts = calculateWmoPoints(windowMaxCode);
      if (curPts > maxPts || (curPts === maxPts && c > windowMaxCode)) {
        windowMaxCode = c;
      }
      if (c >= 51) windowHasRain = true;
      if (Number.isFinite(capes[i])) {
        const val = Math.round(capes[i]);
        capeSamples.push(val);
        if (val > windowMaxCape) windowMaxCape = val;
        if (val < windowMinCape) windowMinCape = val;
      }
      if (cins[i] !== undefined && Number.isFinite(cins[i])) {
        cinSamples.push(Math.abs(Math.round(cins[i])));
      }
      if (Number.isFinite(probs[i]) && probs[i] > windowMaxProb) windowMaxProb = probs[i];
      if (Number.isFinite(precips[i]) && precips[i] > windowMaxPrecip) windowMaxPrecip = precips[i];
    }
  }

  // 2. Previsão diária se não houver amostras na janela exata
  const dailyDates = weather.daily?.time || [];
  const dailyCodes = weather.daily?.weather_code || [];
  const dailyProbs = weather.daily?.precipitation_probability_max || [];
  const dIdx = dailyDates.indexOf(startDate);
  const dailyCode = dIdx >= 0 ? (dailyCodes[dIdx] || 0) : 0;
  const dailyProb = dIdx >= 0 ? (dailyProbs[dIdx] || 0) : 0;

  if (windowSampleCount === 0) {
    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      if (typeof t === 'string' && startDate && t.startsWith(startDate)) {
        const c = codes[i] || 0;
        const curPts = calculateWmoPoints(c);
        const maxPts = calculateWmoPoints(windowMaxCode);
        if (curPts > maxPts || (curPts === maxPts && c > windowMaxCode)) {
          windowMaxCode = c;
        }
        if (c >= 51) windowHasRain = true;
        if (Number.isFinite(capes[i])) {
          const val = Math.round(capes[i]);
          capeSamples.push(val);
          if (val > windowMaxCape) windowMaxCape = val;
          if (val < windowMinCape) windowMinCape = val;
        }
        if (cins[i] !== undefined && Number.isFinite(cins[i])) {
          cinSamples.push(Math.abs(Math.round(cins[i])));
        }
        if (Number.isFinite(probs[i]) && probs[i] > windowMaxProb) windowMaxProb = probs[i];
        if (Number.isFinite(precips[i]) && precips[i] > windowMaxPrecip) windowMaxPrecip = precips[i];
      }
    }
  }

  const effectiveProb = windowSampleCount > 0 ? windowMaxProb : Math.max(windowMaxProb, dailyProb);
  const effectiveCode = windowSampleCount > 0 ? windowMaxCode : Math.max(windowMaxCode, dailyCode);
  const effectiveCape = windowMaxCape;
  const minCape = Number.isFinite(windowMinCape) && windowMinCape !== Infinity ? windowMinCape : effectiveCape;
  const effectiveCin = cinSamples.length ? Math.min(...cinSamples) : null;

  // nextDayCode só é considerado como fallback se não houver amostras horárias e a janela cruzar a virada de data
  let nextDayCode = 0;
  if (windowSampleCount === 0 && endDate && (window.previousDay || endDate !== startDate)) {
    const endIdx = dailyDates.indexOf(endDate);
    if (endIdx >= 0) nextDayCode = dailyCodes[endIdx] || 0;
  }

  const isSevereThunderBlock = [96, 99].includes(effectiveCode) || [96, 99].includes(nextDayCode);
  const isActiveThunderstorm = [95, 97].includes(effectiveCode) || [95, 97].includes(nextDayCode);

  // REGRA FÍSICA MANDATÓRIA (VETO ABSOLUTO): Família do Chuvisco / Garoa (WMO 51, 53, 55)
  // Nuvens quentes estratiformes (< 2.000 m) são FISICAMENTE INCOMPATÍVEIS com a zona de fase mista (-10 °C a 5.000 m).
  // O risco de raios é FORÇADO A ZERO (NULO) com saída antecipada, ignorando qualquer valor de CAPE.
  const isDrizzleShallow = [51, 53, 55].includes(effectiveCode);
  const isCappedEnergy = effectiveCin !== null && effectiveCin > 50 && effectiveCape >= 800 && !isActiveThunderstorm && !isSevereThunderBlock;

  // 1. Nível 4: Pesca Interditada (Score >= 8 OU Trovoada Severa com Granizo WMO 96/99)
  if (isSevereThunderBlock || (effectiveCape >= 2500 && (effectiveCin === null || effectiveCin <= 100))) {
    const pCape = calculateCapePoints(effectiveCape);
    const pWmo = calculateWmoPoints(effectiveCode) || 4;
    const bCarbono = 1;
    const score = pCape + pWmo + bCarbono;
    return {
      level: 'altissimo',
      label: 'PESCA INTERDITADA · RISCO DE VIDA',
      tone: 'extreme',
      hasThunder: true,
      isOrange: false,
      isInterdicted: true,
      isObservation: false,
      showCapeMetric: true,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // 2. Nível 3: Card Vermelho (Trovoada Ativa WMO 95/97 OU (CAPE >= 1200 e WMO 17/29/91-94 e CIN <= 75))
  if (isActiveThunderstorm || (effectiveCape >= 1200 && [17, 29, 91, 92, 93, 94].includes(effectiveCode) && (effectiveCin === null || effectiveCin <= 75))) {
    const pCape = calculateCapePoints(effectiveCape);
    const pWmo = calculateWmoPoints(effectiveCode) || 4;
    const bCarbono = 1;
    const score = pCape + pWmo + bCarbono;
    return {
      level: 'alto',
      label: 'ALTO - Risco de vida',
      tone: 'danger',
      hasThunder: true,
      isOrange: false,
      isInterdicted: false,
      isObservation: false,
      showCapeMetric: true,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // 3. Regra Física Mandatória 1: Veto Absoluto de Garoa / Chuvisco (WMO 51, 53, 55)
  // Fisicamente incompatível com raios (nuvem quente < 2000m sem gelo). Card Normal com observação, sem J/kg, Score = 0.
  if (isDrizzleShallow) {
    return {
      level: 'baixo',
      label: 'Convecção rasa · Garoa',
      tone: 'safe',
      hasThunder: false,
      isOrange: false,
      isInterdicted: false,
      isObservation: true,
      observationType: 'shallow_convection',
      observationIcon: '🌦️',
      observationText: 'Convecção rasa: Garoa passageira. Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.',
      showCapeMetric: false,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape: 0,
      pWmo: 0,
      bCarbono: 0,
      score: 0
    };
  }

  // 4. Regra Física Mandatória 2: Energia Bloqueada por Inversão Térmica (|CIN| > 50 J/kg com CAPE alto)
  // Brisa marítima mantém tampa estável, impedindo convecção profunda. Card Normal com observação e raio, sem J/kg.
  if (isCappedEnergy) {
    return {
      level: 'baixo',
      label: 'Energia bloqueada por inversão',
      tone: 'safe',
      hasThunder: false,
      isOrange: false,
      isInterdicted: false,
      isObservation: true,
      observationType: 'capped_energy',
      observationIcon: '⛅ ⚡',
      observationText: 'Energia bloqueada (|CIN| > 50 J/kg). Nuvens contidas pela brisa. Observe se há nuvens escuras no mar e recolha o equipamento caso o tempo feche.',
      showCapeMetric: false,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape: 0,
      pWmo: 0,
      bCarbono: 0,
      score: 0
    };
  }

  // 5. Instabilidade Real Desbloqueada (Score P_CAPE + P_WMO + B_carbono)
  // Ocorre quando não há veto de garoa (WMO não é 51/53/55) e não há bloqueio de CIN (|CIN| <= 50 ou ausente)
  const pCape = calculateCapePoints(effectiveCape);
  const pWmo = calculateWmoPoints(effectiveCode);
  const bCarbono = calculateCarbonBonus(pCape, pWmo, effectiveCape);
  const score = pCape + pWmo + bCarbono;

  if (score >= 5) {
    return {
      level: 'alto',
      label: 'ALTO - Risco de vida',
      tone: 'danger',
      hasThunder: true,
      isOrange: false,
      isInterdicted: false,
      isObservation: false,
      showCapeMetric: true,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  if (score >= 3 && score <= 4) {
    return {
      level: 'medio',
      label: 'Possibilidade isolada de raios',
      tone: 'warning',
      hasThunder: false,
      isOrange: true,
      isInterdicted: false,
      isObservation: false,
      showCapeMetric: true,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      effectiveCin,
      maxPrecip: windowMaxPrecip,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // Padrão: Card Normal (Score <= 2) -> Pesca liberada com monitoramento (como está no site)
  return {
    level: 'baixo',
    label: 'Baixo',
    tone: 'safe',
    hasThunder: false,
    isOrange: false,
    isInterdicted: false,
    isObservation: false,
    showCapeMetric: false,
    maxCape: effectiveCape,
    minCape,
    capeSamples,
    effectiveCin,
    maxProb: effectiveProb,
    effectiveCode,
    pCape,
    pWmo,
    bCarbono,
    score
  };
}

/**
 * Detecta se uma janela de pesca possui alerta ou previsão de trovoada (WMO codes 95, 96, 99
 * ou instabilidade convectiva severa de raios) ou simulação ativa (?trovoada).
 */
export function checkWindowThunderstorm(window, weather) {
  const risk = getLightningRiskIndex(window, weather);
  return risk.hasThunder;
}

/**
 * Detecta se houve ou há previsão de trovoada/alta instabilidade elétrica nas 1 a 2 horas
 * imediatamente anteriores ao início da janela (período de chegada e montagem da tralha na areia).
 */
export function getPreWindowCautionAlert(window, weather) {
  if (!window || !weather?.hourly?.time) return null;
  const startStr = (window.startDate && window.startHour) ? `${window.startDate}T${window.startHour}` : '';
  if (!startStr) return null;

  const startEpoch = Date.parse(`${startStr}:00Z`);
  if (!Number.isFinite(startEpoch)) return null;

  // Analisa as 2 horas que antecedem o início da janela
  const preStartEpoch = startEpoch - (2 * 3600 * 1000);
  const times = weather.hourly.time || [];
  const codes = weather.hourly.weather_code || [];
  const capes = weather.hourly.cape || [];
  const probs = weather.hourly.precipitation_probability || [];

  let maxCape = 0;
  let maxProb = 0;
  let maxCode = 0;
  let peakTimeStr = null;

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    const epoch = Date.parse(`${t}:00Z`);
    if (epoch >= preStartEpoch && epoch < startEpoch) {
      const c = codes[i] || 0;
      const cape = capes[i] || 0;
      const prob = probs[i] || 0;
      if (c > maxCode) maxCode = c;
      if (cape > maxCape) {
        maxCape = cape;
        peakTimeStr = t.slice(11, 16);
      }
      if (prob > maxProb) maxProb = prob;
    }
  }

  const isThunderCode = [95, 96, 99].includes(maxCode);
  const isSevereCape = maxCape >= 1600 || (maxCape >= 1350 && maxProb >= 45);

  if (isThunderCode || isSevereCape) {
    const timeLabel = peakTimeStr ? `às ${peakTimeStr}` : 'pouco antes da maré';
    const detail = isThunderCode
      ? `Trovoada detectada ${timeLabel}`
      : `Instabilidade elétrica prevista ${timeLabel} (${Math.round(maxCape)} J/kg)`;
    return {
      active: true,
      peakHour: peakTimeStr,
      maxCape,
      maxCode,
      detail,
      message: `Atenção ao armar equipamento: ${detail}. Cuidado com varas de carbono na areia antes do início da janela.`
    };
  }

  return null;
}

const MONTH_NAMES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

function compassDirPt(deg) {
  if (!Number.isFinite(deg)) return '—';
  const dirs = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  return dirs[Math.round(((deg % 360 + 360) % 360) / 45) % 8];
}

function compassFullNamePt(deg) {
  if (!Number.isFinite(deg)) return 'Indefinida';
  const dirs = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
  return dirs[Math.round(((deg % 360 + 360) % 360) / 45) % 8];
}

/**
 * Determina para qual direção geográfica a costa da praia "olha" (exposição ao mar aberto).
 */
export function resolveCoastOrientation(location = {}) {
  const lat = Number(location?.latitude);
  const lon = Number(location?.longitude);
  const name = String(location?.name || 'Praia selecionada');
  const admin = String(location?.admin1 || '');
  const fullText = `${name} ${admin}`.toLowerCase();

  // 1. Costa Norte / Equatorial (AP, PA, MA, PI, CE e Costa Branca RN)
  if ((Number.isFinite(lat) && lat > -5.15 && Number.isFinite(lon) && lon < -35.35) ||
      /\b(cear[aá]|fortaleza|jericoacoara|maranh[aã]o|s[aã]o lu[ií]s|piau[ií]|parna[ií]ba|par[aá]|bel[eé]m|amap[aá])\b/.test(fullText)) {
    return {
      facingDeg: 35,
      facingShort: 'Norte / Nordeste',
      facingCard: 'NNE (35°)',
      coastTitle: 'Costa voltada para o Norte / Nordeste',
      coastDesc: `${name} possui faixa de areia aberta para o quadrante Norte/Nordeste (35°). Ventos de N, NE e L sopram do mar para a praia (maral).`
    };
  }

  // 2. Costa Sudeste Meridional (RJ capital/Região dos Lagos e Litoral de SP — face Sul/Sudeste)
  if ((Number.isFinite(lat) && lat <= -22.75 && lat >= -24.55 && Number.isFinite(lon) && lon <= -41.9 && lon >= -47.2) ||
      /\b(santos|guaruj[aá]|ubatuba|ilhabela|s[aã]o sebasti[aã]o|praia grande|s[aã]o vicente|copacabana|rio de janeiro|arraial do cabo)\b/.test(fullText)) {
    return {
      facingDeg: 145,
      facingShort: 'Sul / Sudeste',
      facingCard: 'SE/S (145°)',
      coastTitle: 'Costa voltada para o Sul / Sudeste',
      coastDesc: `${name} está orientada para o quadrante Sul/Sudeste (145°). Ventos de L, SE e S empurram águas superficiais para a areia (maral).`
    };
  }

  // 3. Costa Sul do Brasil (PR, SC, RS — face Leste/Sudeste)
  if ((Number.isFinite(lat) && lat < -24.55) ||
      /\b(santa catarina|florian[oó]polis|s[aã]o francisco do sul|paran[aá]|rio grande do sul)\b/.test(fullText)) {
    return {
      facingDeg: 110,
      facingShort: 'Leste / Sudeste',
      facingCard: 'ESE (110°)',
      coastTitle: 'Costa voltada para o Leste / Sudeste',
      coastDesc: `${name} possui exposição para o quadrante Leste/Sudeste (110°). Ventos de L e SE sopram diretamente do oceano para a costa.`
    };
  }

  // 4. Costa Oriental Brasileira (RN Leste, PB - João Pessoa/Tambaú, PE, AL, SE, BA, ES — face Leste/Nascente)
  return {
    facingDeg: 90,
    facingShort: 'Leste / Nascente',
    facingCard: 'Leste (90°)',
    coastTitle: 'Costa voltada para o Leste / Nascente',
    coastDesc: `${name} possui costa virada para o Leste/Nascente (90°). Ventos de Leste sopram do mar para a areia (maral) e ventos de Oeste afastam algas (terral).`
  };
}

/**
 * Calcula o Índice de Sargaço Dinâmico cruzando:
 * 1. Sazonalidade Real do Litoral Brasileiro (Norte/Nordeste vs Sudeste/Sul)
 * 2. Geografia do Local (exposição e orientação da praia)
 * 3. Condições de Vento e Maré (Vento Maral vs Terral + Maré de Sizígia / Bancadas Recifais)
 */
export function calculateSargassumIndex({ date, location, windSpeed, windDirection, isSpringTide = false, tideAmplitude = null, highTideLevel = null, waterTemperature = null } = {}) {
  const monthNum = date ? Number(String(date).slice(5, 7)) : (new Date().getMonth() + 1);
  const monthName = MONTH_NAMES_PT[(monthNum - 1 + 12) % 12] || 'Novembro';
  const lat = Number(location?.latitude ?? -7.115);
  const lon = Number(location?.longitude ?? -34.8631);
  const isSubtropical = Number.isFinite(lat) && lat <= -21.5;
  const isEquatorialNorth = !isSubtropical && Number.isFinite(lat) && lat > -5.15 && Number.isFinite(lon) && lon < -35.35;

  // Detecta se há maré viva (sizígia), grande amplitude (>= 1.7m) ou preamar elevada (>= 2.1m) cobrindo recifes
  const hasSpringTide = Boolean(isSpringTide) ||
    (Number.isFinite(tideAmplitude) && tideAmplitude >= 1.7) ||
    (Number.isFinite(highTideLevel) && highTideLevel >= 2.1);

  // 1. Sazonalidade Histórica Calibrada por Litoral Brasileiro
  let seasonScore = 2.6;
  let seasonLabel = 'Histórico Moderado / Alto';
  let seasonWarning = false;
  let seasonText = '';

  if (isEquatorialNorth) {
    // Costa Norte / Equatorial (AP, PA, MA, PI, CE e Costa Branca RN)
    // Influência do Cinturão de Sargaço do Atlântico Tropical (GASB) e Zona de Convergência Intertropical (ZCIT)
    if ([3, 4, 5, 6, 7].includes(monthNum)) {
      seasonScore = [4, 5, 6, 7].includes(monthNum) ? 3.0 : 2.5;
      seasonLabel = `${monthName} · Proliferação Alta`;
      seasonWarning = true;
      seasonText = `Mês de ${monthName} (quadra chuvosa e ZCIT ao sul): alta incidência histórica de bancos de sargaço oceânico e macroalgas costeiras no litoral equatorial.`;
    } else if ([2, 8, 9].includes(monthNum)) {
      seasonScore = 1.7;
      seasonLabel = `${monthName} · Transição Moderada`;
      seasonText = `Mês de ${monthName}: período de transição de correntes e alísios na costa norte, com deriva moderada de algas.`;
    } else {
      seasonScore = 1.0;
      seasonLabel = `${monthName} · Baixa Floração`;
      seasonText = `Mês de ${monthName} (estação seca): menor chegada de manchas oceânicas, ocorrendo apenas desprendimento local sob ventos alísios fortes e marés de sizígia.`;
    }
  } else if (!isSubtropical) {
    // Costa Oriental do Nordeste (RN Leste, PB - João Pessoa, PE, AL, SE, BA, ES)
    // Alta temporada real: Abril a Setembro (inverno/chuvas e ventos alísios de SE fortes)
    // Baixa temporada: Novembro a Fevereiro (verão de águas claras, exceto quando vento maral forte + maré de sizígia arrancam algas dos recifes)
    if ([4, 5, 6, 7, 8, 9].includes(monthNum)) {
      seasonScore = [5, 6, 7, 8].includes(monthNum) ? 3.0 : 2.5;
      seasonLabel = `${monthName} · Proliferação Alta`;
      seasonWarning = true;
      seasonText = `Mês de ${monthName} (inverno/alísios fortes): época de maior proliferação e desprendimento de sargaço nos recifes costeiros do Nordeste, com forte transporte para a areia.`;
    } else if ([3, 10].includes(monthNum)) {
      seasonScore = 1.7;
      seasonLabel = `${monthName} · Transição Moderada`;
      seasonText = `Mês de ${monthName}: transição sazonal no litoral nordestino. Presença moderada de macroalgas em suspensão conforme a força dos ventos alísios.`;
    } else {
      seasonScore = 1.1;
      seasonLabel = `${monthName} · Baixa Floração (Verão)`;
      seasonText = `Mês de ${monthName} (verão nordestino): época de águas mais limpas e menor floração oceânica. Porém, ventos marais moderados/fortes combinados com maré alta podem soltar sargaço das bancadas de recifes costeiros.`;
    }
  } else {
    // Costa Sudeste e Sul (RJ, SP, PR, SC, RS — lat <= -21.5)
    // Maior arribada: Outono e Inverno (Abril a Agosto) devido às frentes frias, ondulações de S/SE e ressacas que arrancam bancos de Sargassum dos costões rochosos
    if ([4, 5, 6, 7, 8].includes(monthNum)) {
      seasonScore = 2.2;
      seasonLabel = `${monthName} · Desprendimento Moderado / Alto`;
      seasonWarning = true;
      seasonText = `Mês de ${monthName} (outono/inverno): passagem frequente de frentes frias e ondulações de Sul/Sudeste aumentam o desprendimento de sargaço dos costões rochosos.`;
    } else if ([3, 9, 10].includes(monthNum)) {
      seasonScore = 1.2;
      seasonLabel = `${monthName} · Transição Sazonal`;
      seasonText = `Mês de ${monthName}: baixa a moderada concentração de algas em deriva nesta latitude, dependendo da entrada de ventos do quadrante Sul.`;
    } else {
      seasonScore = 0.6;
      seasonLabel = `${monthName} · Baixa Incidência`;
      seasonText = `Mês de ${monthName} (verão): menor frequência de ressacas frontais mantém os bancos de sargaço fixos nos costões submersos.`;
    }
  }

  if (Number.isFinite(waterTemperature)) {
    const tempFormatted = waterTemperature.toFixed(1).replace('.', ',');
    if (waterTemperature >= 26.5) {
      seasonText += ` Água do mar medida em ${tempFormatted} °C (aquecida): ambiente térmico favorável para floração e metabolismo biológico de macroalgas.`;
    } else if (waterTemperature <= 21.5) {
      seasonText += ` Água do mar medida em ${tempFormatted} °C (fria): temperaturas mais baixas diminuem o ritmo de reprodução de sargaço.`;
    } else {
      seasonText += ` Água do mar medida em ${tempFormatted} °C: temperatura moderada para a costa nesta época.`;
    }
  }

  // 2. Geografia do Local
  const geo = resolveCoastOrientation(location);

  // 3. Vento e Correnteza (Maral vs Terral vs Costeiro)
  const speed = Number.isFinite(windSpeed) ? windSpeed : 14;
  const deg = Number.isFinite(windDirection) ? ((windDirection % 360) + 360) % 360 : geo.facingDeg;
  const windCard = compassDirPt(deg);
  const windFull = compassFullNamePt(deg);

  const angleDiff = Math.abs(((deg - geo.facingDeg + 540) % 360) - 180);

  let windRegime = 'maral';
  let windRegimeTitle = '';
  let windRegimeText = '';

  if (angleDiff <= 68) {
    windRegime = 'maral';
    windRegimeTitle = `Vento Maral · ${windCard} (${Math.round(deg)}°)`;
    windRegimeText = `Soprando do ${windFull} a ${speed.toFixed(1).replace('.', ',')} km/h (do mar para a terra). Atua como uma vassoura, empurrando as algas da superfície e dos recifes diretamente para a faixa de areia.${hasSpringTide ? ' Maré de sizígia amplifica o arraste sobre os corais.' : ''}`;
  } else if (angleDiff >= 112) {
    windRegime = 'terral';
    windRegimeTitle = `Vento Terral · ${windCard} (${Math.round(deg)}°)`;
    windRegimeText = `Soprando do ${windFull} a ${speed.toFixed(1).replace('.', ',')} km/h (da terra para o mar). Afasta as algas em suspensão da costa, mantendo a água limpa na beira da praia.`;
  } else {
    windRegime = 'lateral';
    windRegimeTitle = `Vento Costeiro · ${windCard} (${Math.round(deg)}°)`;
    windRegimeText = `Soprando paralelo à costa (${windFull}, ${speed.toFixed(1).replace('.', ',')} km/h). Desloca as algas lateralmente pelo canal sem empurrá-las diretamente para a areia.`;
  }

  // 4. Cruzamento Final da Equação: [Sazonalidade] + [Geografia] + [Vento & Maré]
  let level = 'Moderado'; // 'Alto' | 'Moderado' | 'Baixo'
  let tone = 'moderate';  // 'high' | 'moderate' | 'low'

  // Bônus mecânico quando há maré de sizígia (ou preamar alta >= 2.1m) + vento maral sobre bancadas recifais
  const effectiveSpeed = hasSpringTide && windRegime === 'maral' ? speed + 4.0 : speed;

  if (windRegime === 'terral') {
    level = 'Baixo';
    tone = 'low';
  } else if (windRegime === 'maral') {
    if (seasonScore >= 2.5) {
      if (effectiveSpeed >= 14) {
        level = 'Alto';
        tone = 'high';
      } else if (effectiveSpeed >= 6) {
        level = 'Moderado';
        tone = 'moderate';
      } else {
        level = 'Baixo';
        tone = 'low';
      }
    } else if (seasonScore >= 1.5) {
      if (effectiveSpeed >= 18) {
        level = 'Alto';
        tone = 'high';
      } else if (effectiveSpeed >= 10) {
        level = 'Moderado';
        tone = 'moderate';
      } else {
        level = 'Baixo';
        tone = 'low';
      }
    } else {
      // Época de baixa floração (ex: Verão Nov–Fev no Nordeste, seasonScore ~ 1.0–1.1):
      // Se o vento maral estiver >= 18 km/h (ou >= 14 km/h combinado com maré de sizígia / preamar >= 2.1m), arranca algas dos recifes costeiros!
      if (effectiveSpeed >= 18 && seasonScore >= 0.9) {
        level = 'Alto';
        tone = 'high';
      } else if (effectiveSpeed >= 13.5 && seasonScore >= 0.8) {
        level = 'Moderado';
        tone = 'moderate';
      } else {
        level = 'Baixo';
        tone = 'low';
      }
    }
  } else {
    // Vento costeiro / lateral
    if (seasonScore >= 2.5) {
      if (effectiveSpeed >= 15) {
        level = 'Moderado';
        tone = 'moderate';
      } else {
        level = 'Baixo';
        tone = 'low';
      }
    } else if (seasonScore >= 1.5) {
      level = effectiveSpeed >= 18 ? 'Moderado' : 'Baixo';
      tone = level === 'Moderado' ? 'moderate' : 'low';
    } else {
      level = 'Baixo';
      tone = 'low';
    }
  }

  let headline = '';
  let conclusionTitle = '';
  let conclusionText = '';

  if (level === 'Alto') {
    headline = 'Probabilidade Alta de Sargaço na Costa.';
    conclusionTitle = 'Probabilidade Alta · Efeito Vassoura';
    conclusionText = seasonScore < 1.5
      ? 'Mesmo fora do pico sazonal, o vento maral persistente (combinado à força da maré sobre os recifes) desprende e empurra algas costeiras direto para a beira. Evite chicotes com muitos anzóis e limpe o nó do arranque.'
      : 'Vento maral alinhado com época de floração empurra sargaço para a beira. Evite chicotes com muitos anzóis para não acumular peso e limpe o nó do arranque.';
  } else if (level === 'Moderado') {
    headline = 'Probabilidade Moderada de Sargaço.';
    conclusionTitle = 'Probabilidade Moderada · Deriva Parcial';
    conclusionText = seasonScore < 1.5
      ? 'Embora seja época de águas mais limpas, o vento maral sopra contra os recifes costeiros e pode trazer manchas espaçadas de algas na enchente. Arremessos após o primeiro quebra-mar mantêm a linha mais limpa.'
      : 'Podem ocorrer manchas espaçadas de algas na arrebentação durante a enchente. Arremessos após o primeiro quebra-mar mantêm a linha mais limpa.';
  } else {
    headline = 'Probabilidade Baixa · Água Limpa na Beira.';
    conclusionTitle = 'Probabilidade Baixa · Beira Limpa';
    conclusionText = windRegime === 'terral'
      ? 'O vento terral sopra da terra para o oceano aberto e afasta as algas em suspensão da beira da praia. Excelente condição com linha livre de detritos.'
      : 'Baixo transporte superficial de algas em direção à faixa de areia. Excelente condição para manter a isca trabalhando limpa no fundo.';
  }

  const cards = [
    {
      step: '1. SAZONALIDADE (ÉPOCA)',
      title: seasonLabel,
      text: seasonText,
      warning: seasonWarning && level === 'Alto'
    },
    {
      step: '2. GEOGRAFIA (EXPOSIÇÃO)',
      title: `Face ${geo.facingShort}`,
      text: geo.coastDesc,
      warning: false
    },
    {
      step: '3. VENTO & CORRENTES (GATILHO)',
      title: windRegimeTitle,
      text: windRegimeText,
      warning: windRegime === 'maral' && effectiveSpeed >= 14
    },
    {
      step: '4. RESULTADO NA PESCARIA',
      title: conclusionTitle,
      text: conclusionText,
      warning: level === 'Alto'
    }
  ];

  return {
    level,
    tone,
    headline,
    windRegime,
    facingShort: geo.facingShort,
    facingDeg: geo.facingDeg,
    seasonLabel,
    cards
  };
}

export function recommendTackle({ waveHeight = null, wavePeriod = null, windSpeed = null, isFreshwater = false } = {}) {
  if (isFreshwater) {
    return {
      condition: 'Água Doce / Represas & Rios',
      sinker: 'Oliva perfurada 10g a 30g (ou sem chumbo para artificiais)',
      sinkerNote: 'Chumbo oliva solto na linha principal para pesca de fundo, ou jig head / sem peso para plugs.',
      rig: 'Líder de fluorocarbono 0,35mm–0,50mm de 1 metro',
      rigNote: 'Resistência à abrasão contra pedras, troncos e dentes afiados (Traíra/Dourado/Tucunaré).',
      line: 'Multifilamento 20lb a 30lb (0,18mm–0,23mm) 8 fios',
      strategy: 'Trabalhe as estruturas (galhadas, drop-offs e vegetação) nas janelas de maior atividade solunar.'
    };
  }
  const waves = Number.isFinite(waveHeight) ? waveHeight : 1.0;
  const wind = Number.isFinite(windSpeed) ? windSpeed : 16;
  const period = Number.isFinite(wavePeriod) ? wavePeriod : 8;

  if (waves >= 1.5 || wind >= 26) {
    return {
      condition: 'Mar Agitado / Correnteza Forte',
      sinker: 'Pirâmide ou Garra · 120g a 150g',
      sinkerNote: 'Crava na areia e evita que a linha corra lateralmente na arrebentação.',
      rig: 'Chicote curto (2 pernadas de 25cm) em fluorocarbono 0,40mm',
      rigNote: 'Pernadas curtas evitam embolar no rebojo das ondas.',
      line: 'Multifilamento 0,18mm–0,20mm + arranque cônico 0,25–0,50mm',
      strategy: 'Mantenha a vara alta no espera (4,20m+) para tirar a barriga da linha da primeira quebra.'
    };
  }
  if (waves >= 0.85 || wind >= 16 || period >= 10) {
    return {
      condition: 'Mar Moderado · Excelente Oxigenação',
      sinker: 'Pirâmide, Sextavada ou Carambola · 90g a 120g',
      sinkerNote: 'Bom alcance de arremesso e estabilidade no fundo do primeiro e segundo valão.',
      rig: 'Chicote padrão (2 pernadas de 35cm) c/ rotor e miçanga',
      rigNote: 'Permite trabalhar isca de fundo (betara/corvina) e meia-água (pampo).',
      line: 'Multifilamento 0,14mm–0,18mm + arranque 0,45mm',
      strategy: 'Explore a borda da espuma branca e a descida do primeiro valão.'
    };
  }
  return {
    condition: 'Mar Calmo · Água Limpa e Pouco Arrasto',
    sinker: 'Gota, Oliva ou Beach Bomb · 65g a 90g',
    sinkerNote: 'Aerodinâmica para arremessos longos e permite recolhimento lento ("arrastadinho").',
    rig: 'Chicote longo (pernadas de 45cm–50cm) em fluorocarbono 0,30mm',
    rigNote: 'Apresentação discreta e natural para peixes mais ariscos na água clara.',
    line: 'Multifilamento fino 0,12mm–0,16mm + arranque 0,40mm',
    strategy: 'Varra os poços mais fundos recolhendo meia volta de manivela a cada 2 minutos.'
  };
}

export function tideAmplitudeInfo(points = [], events = []) {
  const levels = (events.length ? events : points).map(item => item.level).filter(Number.isFinite);
  if (levels.length < 2) return null;
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const amplitude = Math.max(0, max - min);
  const category = amplitude >= 2.0 ? 'Maré Viva (Grande Amplitude)' : amplitude >= 1.3 ? 'Amplitude Moderada' : 'Maré Morta (Pequena Amplitude)';
  return { min, max, amplitude, category };
}

export const COASTAL_REGIONS = {
  norte: { id: 'norte', label: 'Norte', long: 'litoral Norte e costa amazônica' },
  nordeste: { id: 'nordeste', label: 'Nordeste', long: 'litoral Nordeste' },
  sudeste: { id: 'sudeste', label: 'Sudeste', long: 'litoral Sudeste' },
  sul: { id: 'sul', label: 'Sul', long: 'litoral Sul' }
};

/**
 * Classifica um ponto do litoral brasileiro em uma das quatro regiões costeiras.
 * Retorna null para locais fora do Brasil ou sem coordenadas válidas.
 */
export function coastalRegionFor(location) {
  const lat = Number(location?.latitude), lon = Number(location?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const country = String(location?.country_code || 'BR').toUpperCase();
  if (country !== 'BR') return null;
  if (lat > 5.5 || lat < -34.5 || lon > -28 || lon < -74) return null;
  if (lat > -3.2 && lon < -42) return 'norte';
  if (lat >= -18.3) return 'nordeste';
  if (lat >= -25.3) return 'sudeste';
  return 'sul';
}

export const SPECIES_CATALOG = [
  {
    id: 'pampo',
    name: 'Pampo-galhudo / Pampinho',
    scientific: 'Trachinotus goodei · carolinus',
    photoTaxon: 'Trachinotus goodei',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Tatuíra', 'Corrupto', 'Camarão', 'Sarnambi'],
    hook: 'Maruseigo #12 a #14 ou Chinu #4',
    minSize: '25 cm',
    bestTide: 'Duas últimas horas da enchente com espuma ativa',
    tip: 'Coloque um flutuador ou miçanga amarelo-fluorescente antes do anzol na pernada superior. O pampo é predador visual e ataca na espuma.'
  },
  {
    id: 'betara',
    name: 'Betara / Papa-terra',
    scientific: 'Menticirrhus americanus',
    photoTaxon: 'Menticirrhus americanus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Camarão', 'Minhoca de praia', 'Corrupto', 'Sarnambi'],
    hook: 'Maruseigo #12 a #14 (pernada baixa)',
    minSize: '20 cm',
    bestTide: 'Início da enchente e reponto da maré alta',
    tip: 'Alimenta-se rente à areia. Deixe a pernada inferior bem próxima à chumbada nos poços de água mais escura.'
  },
  {
    id: 'robalo',
    name: 'Robalo-flecha / Peva',
    scientific: 'Centropomus undecimalis · parallelus',
    photoTaxon: 'Centropomus undecimalis',
    waterType: 'mar',
    alsoRio: true,
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sardinha', 'Artificial', 'Isca Viva'],
    hook: 'Wide Gap #2/0, Circle Hook ou Plugs 9cm',
    minSize: '35 cm (Peva) · 50 cm (Flecha)',
    bestTide: 'Maré correndo forte na boca de rios e valões',
    tip: 'Caça de emboscada na transição entre água clara e turva (mar e rio). Excelente no amanhecer e pôr do sol.'
  },
  {
    id: 'corvina',
    name: 'Corvina-de-linha',
    scientific: 'Micropogonias furnieri',
    photoTaxon: 'Micropogonias furnieri',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Camarão', 'Corrupto', 'Sardinha', 'Sarnambi'],
    hook: 'Maruseigo #14 a #16 ou Chinu #6',
    minSize: '25 cm',
    bestTide: 'Três horas antes da preamar, especialmente à tardinha/noite',
    tip: 'Costuma encostar em cardumes quando a água está levemente turva ou esverdeada. Arremesse além da primeira quebra.'
  },
  {
    id: 'xareu',
    name: 'Xaréu / Xerelete',
    scientific: 'Caranx hippos · latus',
    photoTaxon: 'Caranx hippos',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Camarão', 'Artificial', 'Isca Viva'],
    hook: 'Circle Hook #1/0 ou Chinu #7 reforçado',
    minSize: '30 cm',
    bestTide: 'Pico da enchente nas saídas de corrente de retorno',
    tip: 'Corrida explosiva! Mantenha a fricção do molinete calibrada para não estourar a pernada na primeira arrancada.'
  },
  {
    id: 'sargo',
    name: 'Sargo-de-dente',
    scientific: 'Archosargus probatocephalus',
    photoTaxon: 'Archosargus probatocephalus',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Tatuíra', 'Camarão', 'Corrupto', 'Ouriço', 'Sarnambi'],
    hook: 'Chinu #5 a #7 (haste grossa)',
    minSize: '20 cm',
    bestTide: 'Maré alta cobrindo os recifes e corais',
    tip: 'Possui dentição muito forte capaz de abrir anzóis finos. Arremesse na beira da espuma próxima às pedras.'
  },
  {
    id: 'bagre',
    name: 'Bagre-marinho / Bagre-guri',
    scientific: 'Genidens barbus · Genidens genidens',
    photoTaxon: 'Genidens barbus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Sardinha', 'Camarão', 'Minhoca de praia', 'Sarnambi'],
    hook: 'Maruseigo #16 a #18',
    minSize: '25 cm (Guri) · 40 cm (Branco)',
    bestTide: 'Maré enchendo à noite ou com água barrenta',
    tip: 'Use alicate para retirar o anzol com segurança e nunca segure próximo aos três ferrões serrilhados.'
  },
  {
    id: 'tibiro',
    name: 'Tibiro / Guaivira',
    scientific: 'Oligoplites saurus',
    photoTaxon: 'Oligoplites saurus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Camarão', 'Sardinha', 'Artificial'],
    hook: 'Maruseigo #14 na pernada superior c/ flutuador',
    minSize: '25 cm',
    bestTide: 'Maré alta com água limpa a esverdeada',
    tip: 'Caça na superfície e meia-água. Filete de sardinha ou camarão com flutuador branco é imbatível.'
  },
  {
    id: 'anchova',
    name: 'Anchova / Enchova',
    scientific: 'Pomatomus saltatrix',
    photoTaxon: 'Pomatomus saltatrix',
    regions: ['sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Artificial'],
    hook: 'Chinu #6 a #8 com empate de aço curto',
    minSize: '35 cm',
    bestTide: 'Enchente com mar mexido e água verde, ao amanhecer',
    tip: 'Dentes afiadíssimos cortam náilon fino: use empate de aço. Costuma passar em cardumes junto às frentes frias.'
  },
  {
    id: 'espada',
    name: 'Peixe-espada',
    scientific: 'Trichiurus lepturus',
    photoTaxon: 'Trichiurus lepturus',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Artificial'],
    hook: 'Maruseigo #16 a #18 com cabo de aço fino',
    minSize: '50 cm',
    bestTide: 'Noite com maré enchendo perto de canais e píeres',
    tip: 'Ataca iscas brilhantes em meia-água. Filé de sardinha bem esticado no anzol e recolhimento lento funcionam melhor.'
  },
  {
    id: 'carapeba',
    name: 'Carapeba',
    scientific: 'Eugerres brasilianus',
    photoTaxon: 'Eugerres brasilianus',
    regions: ['nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Minhoca de praia'],
    hook: 'Maruseigo #10 a #12 (pernada fina)',
    minSize: '20 cm',
    bestTide: 'Início da vazante na boca de mangues e rios',
    tip: 'Boca pequena e mordida delicada: use isca miúda e linha leve. Muito comum em estuários com fundo de lama e areia.'
  },
  {
    id: 'pescada-amarela',
    name: 'Pescada-amarela',
    scientific: 'Cynoscion acoupa',
    photoTaxon: 'Cynoscion acoupa',
    regions: ['norte', 'nordeste'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Camarão', 'Sardinha', 'Artificial'],
    hook: 'Chinu #8 ou Circle Hook #2/0',
    minSize: '45 cm',
    bestTide: 'Marés de sizígia, na virada da maré em canais fundos',
    tip: 'Prefere água barrenta e correnteza. Camarão vivo arrastado rente ao fundo é a isca mais produtiva.'
  },
  {
    id: 'camurupim',
    name: 'Camurupim / Pirapema',
    scientific: 'Megalops atlanticus',
    photoTaxon: 'Megalops atlanticus',
    regions: ['norte', 'nordeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Artificial', 'Camarão'],
    hook: 'Circle Hook #4/0 a #6/0 com líder grosso',
    minSize: 'Pesque e solte',
    bestTide: 'Maré enchendo em barras de rio, ao amanhecer',
    tip: 'Espécie vulnerável: prefira o pesque e solte. Saltos acrobáticos exigem paciência e fricção suave.'
  },
  {
    id: 'cioba',
    name: 'Cioba / Sioba',
    scientific: 'Lutjanus synagris',
    photoTaxon: 'Lutjanus synagris',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sardinha', 'Lula'],
    hook: 'Chinu #4 a #6 ou Maruseigo #14',
    minSize: '25 cm',
    bestTide: 'Enchente cobrindo parcéis e recifes de coral',
    tip: 'Coloração avermelhada característica. Carne nobre e muito valorizada na costa paraibana e nordestina. Iscas frescas rente às pedras.'
  },
  {
    id: 'cavala',
    name: 'Cavala / Cavala-branca',
    scientific: 'Scomberomorus cavalla',
    photoTaxon: 'Scomberomorus cavalla',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Artificial'],
    hook: 'Anzol #3/0 a #5/0 com empate de aço flexível',
    minSize: '40 cm',
    bestTide: 'Reponto da maré alta e águas limpas com sol forte',
    tip: 'Predador velocíssimo com dentes cortantes. Muito comum em pontões, quebra-mares (como o Dique de Cabedelo) e pesca embarcada.'
  },
  {
    id: 'badejo',
    name: 'Badejo / Serigado',
    scientific: 'Mycteroperca bonaci · Epinephelus',
    photoTaxon: 'Mycteroperca bonaci',
    regions: ['nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Camarão', 'Lula'],
    hook: 'Circle Hook #4/0 a #6/0 reforçado',
    minSize: '45 cm',
    bestTide: 'Estofa da maré alta sobre lajes e parcéis',
    tip: 'Peixe de toca e fundo de pedra. Ao fisgar, mantenha a pressão imediata para evitar que entoque nas fendas de coral.'
  },
  {
    id: 'guarajuba',
    name: 'Guarajuba / Carimbamba',
    scientific: 'Carangoides crysos',
    photoTaxon: 'Carangoides crysos',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Camarão', 'Artificial'],
    hook: 'Maruseigo #14 a #16 ou Chinu #5',
    minSize: '25 cm',
    bestTide: 'Maré enchendo com correnteza ativa',
    tip: 'Da família dos carangídeos (parentes do xaréu), ataca em cardume na meia-água. Responde muito bem a pequenos jigs e plugs rápidos.'
  },
  {
    id: 'pitangola',
    name: 'Pitangola / Olhete',
    scientific: 'Seriola rivoliana',
    photoTaxon: 'Seriola rivoliana',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Artificial', 'Lula'],
    hook: 'Circle Hook #2/0 a #4/0',
    minSize: '35 cm',
    bestTide: 'Maré correndo forte em cabeços de pedra e canais fundos',
    tip: 'Nativa da costa nordestina e parcéis. Excelente briga de corrida contínua; use linha de monofilamento resistente ao atrito.'
  },
  {
    id: 'tainha',
    name: 'Tainha / Parati',
    scientific: 'Mugil liza · Mugil curema',
    photoTaxon: 'Mugil liza',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Minhoca de praia', 'Camarão', 'Massa de pão'],
    hook: 'Mosquitinho ou Maruseigo #8 a #10',
    minSize: '25 cm',
    bestTide: 'Início da enchente com mar manso e água clara',
    tip: 'Boca mole e alimentação herbívora/detritívora. Exige chicote fino, bóia leve e ferrada sutil no momento do toque.'
  },
  {
    id: 'coro',
    name: 'Coró / Cocoroca',
    scientific: 'Pomadasys corvinaeformis',
    photoTaxon: 'Pomadasys corvinaeformis',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Camarão', 'Tatuíra', 'Corrupto'],
    hook: 'Maruseigo #10 a #12',
    minSize: '15 cm',
    bestTide: 'Qualquer estágio de maré com água batida na beira',
    tip: 'Emite som característico tipo ronco ao sair da água. Muito abundante nas praias urbanas da Paraíba e do Nordeste.'
  },
  {
    id: 'porquinho',
    name: 'Peixe-porquinho / Peroá',
    scientific: 'Balistes capriscus',
    photoTaxon: 'Balistes capriscus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Lula', 'Sardinha'],
    hook: 'Chinu #2 a #4 (haste curta e reforçada)',
    minSize: '20 cm',
    bestTide: 'Reponto da maré perto de recifes e costões',
    tip: 'Pele grossa e dentes frontais incisivos capazes de triturar conchas. Deixe a isca bem amarrada com elastricot.'
  },
  {
    id: 'arabaiana',
    name: 'Arabaiana / Olho-de-boi',
    scientific: 'Seriola dumerili',
    photoTaxon: 'Seriola dumerili',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Sardinha', 'Artificial', 'Lula'],
    hook: 'Circle Hook #5/0 a #7/0',
    minSize: '50 cm',
    bestTide: 'Marés vivas na boca da barra e parcéis afastados',
    tip: 'Grande troféu do litoral nordestino, apelidado de locomotiva dos mares. Exige carretilha ou molinete de grande porte com muito freio.'
  },
  {
    id: 'vermelho',
    name: 'Vermelho / Caranha',
    scientific: 'Lutjanus purpureus · jocu',
    photoTaxon: 'Lutjanus purpureus',
    regions: ['norte', 'nordeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Camarão', 'Lula'],
    hook: 'Circle Hook #3/0 a #5/0',
    minSize: '30 cm',
    bestTide: 'Noite de lua crescente ou cheia em parcéis',
    tip: 'Habita fendas de arrecifes costeiros e águas mais profundas. Ataque fulminante que exige ferrada firme e rápida.'
  },
  {
    id: 'garoupa',
    name: 'Garoupa-verdadeira',
    scientific: 'Epinephelus marginatus',
    photoTaxon: 'Epinephelus marginatus',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Camarão', 'Lula'],
    hook: 'Circle Hook #3/0 a #6/0',
    minSize: '47 cm',
    bestTide: 'Maré alta banhando os costões e quebra-mares',
    tip: 'Espécie territorial de fundo de pedra. Respeite o tamanho mínimo de reprodução para manter o equilíbrio costeiro.'
  },
  {
    id: 'ubarana',
    name: 'Ubarana / Ubarana-rato',
    scientific: 'Elops saurus',
    photoTaxon: 'Elops saurus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Camarão', 'Sardinha', 'Artificial'],
    hook: 'Maruseigo #14 a #16',
    minSize: '30 cm',
    bestTide: 'Início da enchente em barras de rios e lagoas costeiras',
    tip: 'Saltadora espetacular, apelidada de ladyfish. Ataca plugs de superfície e camarões vivos com muita vivacidade.'
  },
  {
    id: 'peixe-galo',
    name: 'Peixe-galo',
    scientific: 'Selene vomer',
    photoTaxon: 'Selene vomer',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Camarão', 'Tatuíra', 'Minhoca de praia'],
    hook: 'Maruseigo #12 a #14',
    minSize: '20 cm',
    bestTide: 'Maré enchente com água limpa a transparente',
    tip: 'Corpo comprimido prateado com longos filamentos dorsais. Alimenta-se de pequenos crustáceos na areia macia.'
  },
  {
    id: 'miraguaia',
    name: 'Miraguaia / Piraúna',
    scientific: 'Pogonias cromis',
    photoTaxon: 'Pogonias cromis',
    regions: ['sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Corrupto', 'Tatuíra', 'Caranguejo'],
    hook: 'Circle Hook #2/0 a #4/0',
    minSize: '40 cm',
    bestTide: 'Maré vazando ou reponto de baixa no fundo de valões',
    tip: 'Parente gigante da corvina com barbilhões no queixo. Muito comum no litoral sulista, alimentando-se de moluscos no fundo.'
  },
  {
    id: 'carapau',
    name: 'Carapau / Xixarro',
    scientific: 'Trachurus lathami',
    photoTaxon: 'Trachurus lathami',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Camarão', 'Sardinha', 'Artificial'],
    hook: 'Maruseigo #10 a #12 com pernada fina',
    minSize: '15 cm',
    bestTide: 'Água limpa corrente na meia-água',
    tip: 'Cardumes rápidos que atacam sabikis e iscas miúdas. Excelente como isca viva para predadores maiores como cavala e xaréu.'
  },
  {
    id: 'badejo-quadrado',
    name: 'Badejo-quadrado / Badejo-preto',
    scientific: 'Mycteroperca bonaci',
    photoTaxon: 'Mycteroperca bonaci',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Lula', 'Isca Viva', 'Artificial'],
    hook: 'Circle Hook #5/0 a #7/0 reforçado',
    minSize: '45 cm',
    bestTide: 'Reponto da maré cheia sobre cabeços de pedra e parcéis',
    tip: 'Troféu de força bruta nos arrecifes nordestinos. Mantenha o freio travado nos primeiros segundos para não entocar.'
  },
  {
    id: 'peixe-frade',
    name: 'Peixe-frade / Paru',
    scientific: 'Pomacanthus paru',
    photoTaxon: 'Pomacanthus paru',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Ouriço', 'Sarnambi'],
    hook: 'Chinu #3 a #5',
    minSize: 'Pesque e solte (Ornamental/Recifal)',
    bestTide: 'Maré alta com água cristalina nos recifes costeiros',
    tip: 'Habita corais e paredões de pedra. Espécie recifal de grande importância ecológica; pratique o pesque e solte.'
  },
  {
    id: 'peixe-cirurgiao',
    name: 'Peixe-cirurgião / Caraúna',
    scientific: 'Acanthurus bahianus · coeruleus',
    photoTaxon: 'Acanthurus bahianus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Massa', 'Ouriço'],
    hook: 'Maruseigo #8 a #10 (boca pequena)',
    minSize: 'Pesque e solte (Recifal)',
    bestTide: 'Enchente banhando os platôs de arrecifes',
    tip: 'Atenção ao espinho afiado em forma de bisturi na base da cauda! Segure com pano úmido ao retirar o anzol.'
  },
  {
    id: 'sariema',
    name: 'Sariema / Salema',
    scientific: 'Anisotremus virginicus · Haemulon',
    photoTaxon: 'Anisotremus virginicus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Tatuíra', 'Ouriço'],
    hook: 'Maruseigo #10 a #12 ou Chinu #3',
    minSize: '18 cm',
    bestTide: 'Duas horas antes da maré cheia perto de pedras e corais',
    tip: 'Anda em cardumes grandes ao redor de arrecifes e costões. Isca de camarão ou sarnambi no fundo de cascalho é infalível.'
  },
  {
    id: 'budiao-azul',
    name: 'Budião-azul / Peixe-papagaio',
    scientific: 'Scarus trispinosus',
    photoTaxon: 'Scarus trispinosus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Ouriço', 'Caranguejo', 'Camarão'],
    hook: 'Chinu #6 a #8 (aço reforçado)',
    minSize: 'Pesque e solte (Espécie Protegida)',
    bestTide: 'Maré cheia sobre os recifes de coral',
    tip: 'Possui bico ósseo fortíssimo. Espécie protegida essencial para a formação de areia nos corais: fotografe e solte sempre!'
  },
  {
    id: 'carapitanga',
    name: 'Carapitanga / Vermelho-ariocó',
    scientific: 'Lutjanus jocu · Lutjanus alexandrei',
    photoTaxon: 'Lutjanus jocu',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sardinha', 'Lula', 'Sarnambi'],
    hook: 'Chinu #5 a #7 ou Maruseigo #14',
    minSize: '25 cm',
    bestTide: 'Entardecer e noite com maré enchendo nos recifes',
    tip: 'Um dos peixes mais cobiçados nas praias com pedras e corais do Nordeste. Ataca iscas de sardinha e camarão rente às fendas.'
  },
  {
    id: 'galo-de-fogo',
    name: 'Galo-de-fogo / Peixe-esquilo',
    scientific: 'Holocentrus adscensionis',
    photoTaxon: 'Holocentrus adscensionis',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Sardinha'],
    hook: 'Maruseigo #12 a #14',
    minSize: '18 cm',
    bestTide: 'Pesca noturna na maré alta junto aos arrecifes',
    tip: 'Olhos grandes adaptados à noite e nadadeiras com espinhos agudos. Muito ativo à noite nos cabeços de pedra.'
  },
  {
    id: 'boca-de-ouro',
    name: 'Boca-de-ouro / Xira',
    scientific: 'Haemulon aurolineatum · plumierii',
    photoTaxon: 'Haemulon plumierii',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Lula', 'Minhoca de praia'],
    hook: 'Maruseigo #10 a #14',
    minSize: '18 cm',
    bestTide: 'Enchente em fundos mistos de areia e cascalho/recife',
    tip: 'Recebe esse nome pelo interior da boca alaranjado/dourado intenso. Excelente também como isca viva para grandes predadores.'
  },
  {
    id: 'mariquita',
    name: 'Mariquita / Fogueira',
    scientific: 'Myripristis jacobus',
    photoTaxon: 'Myripristis jacobus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Lula'],
    hook: 'Maruseigo #10 a #12',
    minSize: '15 cm',
    bestTide: 'Maré cheia noturna sobre recifes e lajes',
    tip: 'Peixe avermelhado de escamas ásperas muito comum nos parcéis da Paraíba e Pernambuco. Carrega o anzol rápido para a toca.'
  },
  {
    id: 'peixe-cofrinho',
    name: 'Peixe-cofrinho / Baiacu-cofre',
    scientific: 'Lactophrys trigonus · Acanthostracion',
    photoTaxon: 'Lactophrys trigonus',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Ouriço'],
    hook: 'Maruseigo #8 a #10',
    minSize: 'Pesque e solte',
    bestTide: 'Maré mansa em piscinas naturais e recifes',
    tip: 'Corpo protegido por uma carapaça óssea rígida triangular. Curioso e dócil, devolva sempre vivo à água.'
  },
  {
    id: 'guriata',
    name: 'Guriatã / Coró-amarelo',
    scientific: 'Conodon nobilis',
    photoTaxon: 'Conodon nobilis',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Camarão', 'Tatuíra', 'Sarnambi', 'Corrupto'],
    hook: 'Maruseigo #12 a #14',
    minSize: '20 cm',
    bestTide: 'Enchente com espuma batendo no primeiro valão',
    tip: 'Listras amareladas e pretas bem marcadas e ronco forte. Bate com violência na beira da praia ao entardecer.'
  },
  {
    id: 'dourado-do-mar',
    name: 'Dourado-do-mar / Mahi-mahi',
    scientific: 'Coryphaena hippurus',
    photoTaxon: 'Coryphaena hippurus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Sardinha', 'Lula', 'Artificial', 'Isca Viva'],
    hook: 'Circle Hook #4/0 a #6/0 ou Jigs/Plugs',
    minSize: '50 cm',
    bestTide: 'Águas azuis quentes e correntes marinhas próximas à costa',
    tip: 'Coloração verde-dourada elétrica inconfundível e saltos espetaculares. Costuma acompanhar sargaços flutuantes.'
  },
  {
    id: 'serra',
    name: 'Peixe-serra / Sarda',
    scientific: 'Scomberomorus brasiliensis',
    photoTaxon: 'Scomberomorus brasiliensis',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Artificial', 'Isca Viva'],
    hook: 'Anzol #2/0 a #4/0 com cabo de aço flexível curto',
    minSize: '35 cm',
    bestTide: 'Início da enchente com água esverdeada a limpa',
    tip: 'Pintas amarelas nas laterais e corrida fulminante. Use colher prateada, pequenos plugs ou filé de sardinha no arremesso longo.'
  },
  {
    id: 'atum-amarelo',
    name: 'Atum-de-nadadeira-amarela / Albacora',
    scientific: 'Thunnus albacares',
    photoTaxon: 'Thunnus albacares',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Sardinha', 'Lula', 'Artificial', 'Isca Viva'],
    hook: 'Circle Hook #6/0 a #8/0 ou Jumping Jigs',
    minSize: '50 cm',
    bestTide: 'Virada de maré em paredes continentais e águas profundas',
    tip: 'Pura potência oceânica. Exige carretilha ou molinete com excelente capacidade de linha e líder de fluorocarbono pesado.'
  },
  {
    id: 'bonito',
    name: 'Bonito-listrado / Bonito-pintado',
    scientific: 'Euthynnus alletteratus · Katsuwonus pelamis',
    photoTaxon: 'Euthynnus alletteratus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sardinha', 'Artificial', 'Lula'],
    hook: 'Chinu #7 ou Jigs metálicos de 20g a 40g',
    minSize: '30 cm',
    bestTide: 'Maré enchendo quando há rebojos de manjubas na superfície',
    tip: 'Briga desproporcional ao tamanho! Observe as aves marinhas mergulhando para arremessar no meio do cardume.'
  },
  {
    id: 'carapicu',
    name: 'Carapicu / Escrivão',
    scientific: 'Eucinostomus argenteus · melanopterus',
    photoTaxon: 'Eucinostomus argenteus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Beira & 1º Valão',
    baits: ['Camarão', 'Minhoca de praia', 'Sarnambi', 'Tatuíra'],
    hook: 'Maruseigo #8 a #10',
    minSize: '15 cm',
    bestTide: 'Maré subindo em praias mansas e bocas de barra',
    tip: 'Boca protrátil em forma de tubo que suga pequenos pedaços de camarão e sarnambi. Excelente também como isca viva para robalo.'
  },
  {
    id: 'linguado',
    name: 'Linguado-da-areia',
    scientific: 'Paralichthys brasiliensis',
    photoTaxon: 'Paralichthys brasiliensis',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Isca Viva', 'Camarão', 'Sardinha', 'Artificial'],
    hook: 'Wide Gap #1/0 a #3/0 ou Chinu #6',
    minSize: '35 cm',
    bestTide: 'Vazante (maré secando) nas bordas dos bancos de areia',
    tip: 'Fica camuflado na areia esperando peixinhos e camarões passarem pela saída dos valões. Trabalhe iscas soft ou filé arrastando devagar.'
  },
  {
    id: 'cavalo-marinho',
    name: 'Cavalo-marinho-raiado',
    scientific: 'Hippocampus reidi',
    photoTaxon: 'Hippocampus reidi',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão'],
    hook: 'Não pescar (Proteção Integral)',
    minSize: 'Protegido · Soltura Imediata',
    bestTide: 'Estuários, manguezais e recifes rasos',
    tip: 'Espécie ameaçada e protegida por lei. Caso se prenda acidentalmente na linha, mantenha-o dentro da água e libere imediatamente.'
  },
  {
    id: 'cacao-rola-rola',
    name: 'Cação-rola-rola / Cação-viola',
    scientific: 'Rhizoprionodon porosus · Pseudobatos',
    photoTaxon: 'Rhizoprionodon porosus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Sardinha', 'Lula', 'Camarão'],
    hook: 'Circle Hook #3/0 a #5/0 com empate de aço curto',
    minSize: 'Pesque e solte (Preservação)',
    bestTide: 'Noite com maré enchendo no segundo valão',
    tip: 'Muito frequente no surfcasting noturno com isca de sardinha. Use anzol circular (Circle Hook) para fisgar no canto da boca e facilitar a soltura.'
  },
  {
    id: 'raia-prego',
    name: 'Raia-prego / Arraia-manteiga',
    scientific: 'Hypanus americanus · guttatus',
    photoTaxon: 'Hypanus americanus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: '2º Valão & Fundo',
    baits: ['Camarão', 'Sardinha', 'Corrupto', 'Sarnambi'],
    hook: 'Circle Hook #2/0 a #4/0 ou Maruseigo #16',
    minSize: 'Pesque e solte',
    bestTide: 'Reponto da maré em fundos de areia e lama',
    tip: '⚠️ CUIDADO: Possui ferrão venenoso serrilhado na cauda! Quando ela grudar no fundo como uma ventosa, mantenha a linha esticada sob pressão constante e corte a linha rente ao anzol na beira da água.'
  },
  {
    id: 'raia-chita',
    name: 'Raia-chita / Arraia-pintada',
    scientific: 'Aetobatus narinari',
    photoTaxon: 'Aetobatus narinari',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Sarnambi', 'Camarão', 'Corrupto', 'Caranguejo'],
    hook: 'Circle Hook #3/0 (Soltura obrigatória)',
    minSize: 'Pesque e solte (Protegida)',
    bestTide: 'Maré alta em canais profundos e recifes',
    tip: 'Conhecida pelos saltos fora da água e dorso coberto de pintas brancas. Alimenta-se de moluscos como sarnambi. Espécie vulnerável: solte sempre!'
  },
  {
    id: 'baiacu',
    name: 'Baiacu-arara / Baiacu-pintado',
    scientific: 'Lagocephalus laevigatus · Sphoeroides testudineus',
    photoTaxon: 'Lagocephalus laevigatus',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Poços',
    baits: ['Camarão', 'Sardinha', 'Sarnambi', 'Lula'],
    hook: 'Chinu #5 a #7 de haste longa',
    minSize: 'Pesque e solte (Tóxico)',
    bestTide: 'Qualquer maré em praias, canais e estuários',
    tip: '⚠️ Possui tetrodotoxina letal nas vísceras e bico fortíssimo que corta linhas de monofilamento! Use alicate de bico longo para desengatar e devolva à água.'
  },
  {
    id: 'moreia-pintada',
    name: 'Moreia-pintada / Moreia-verde',
    scientific: 'Gymnothorax moringa · funebris',
    photoTaxon: 'Gymnothorax moringa',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Sardinha', 'Lula', 'Camarão'],
    hook: 'Chinu #6 a #8 com empate reforçado',
    minSize: 'Pesque e solte',
    bestTide: 'Maré cheia entre fendas de corais e pedras',
    tip: 'Habita tocas nos recifes e tem mordida muito forte e dentes voltados para trás. Nunca tente segurar com a mão; use alicate longo.'
  },
  {
    id: 'peixe-morcego',
    name: 'Peixe-morcego',
    scientific: 'Ogcocephalus vespertilio',
    photoTaxon: 'Ogcocephalus vespertilio',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Sarnambi', 'Minhoca de praia'],
    hook: 'Maruseigo #10 a #12',
    minSize: 'Pesque e solte (Curiosidade Marinha)',
    bestTide: 'Águas calmas junto a recifes e fundos de cascalho',
    tip: 'Caminha sobre o fundo usando as nadadeiras peitorais como patas. Inofensivo e exótico, libere com cuidado.'
  },
  {
    id: 'peixe-leao',
    name: 'Peixe-leão (Espécie Invasora)',
    scientific: 'Pterois volitans',
    photoTaxon: 'Pterois volitans',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'estruturas',
    zoneLabel: 'Estuários & Pedras',
    baits: ['Camarão', 'Isca Viva', 'Sardinha', 'Artificial'],
    hook: 'Maruseigo #14 ou Arpão/Puçá de manejo',
    minSize: 'Invasor · Não devolva ao mar',
    bestTide: 'Recifes, naufrágios e cabeços de pedra',
    tip: '🚨 ALERTA MÁXIMO: Espécie invasora com 18 espinhos venenosos nas nadadeiras! Jamais toque nos espinhos. Por ser invasor nocivo aos recifes brasileiros, órgãos ambientais recomendam não devolver vivo ao mar.'
  },
  // === ESPÉCIES DE RIO / ÁGUA DOCE DO BRASIL ===
  {
    id: 'tucunare',
    name: 'Tucunaré-azul / Amarelo / Açu',
    scientific: 'Cichla piquiti · kelberi · temensis',
    photoTaxon: 'Cichla ocellaris',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'estruturas',
    zoneLabel: 'Galhadas & Estruturas (Rio/Açude)',
    baits: ['Artificial', 'Isca Viva', 'Camarão'],
    hook: 'Garateias reforçadas ou Wide Gap #2/0',
    minSize: '30 cm a 35 cm (Pesque e solte recomendado)',
    bestTide: 'Amanhecer e fim de tarde em pontas de ilha e galhadas',
    tip: 'Embaixador da pesca esportiva brasileira! Ataca iscas de superfície (hélices, zaras e poppers) com explosões memoráveis.'
  },
  {
    id: 'traira',
    name: 'Traíra / Trairão',
    scientific: 'Hoplias malabaricus · aimara',
    photoTaxon: 'Hoplias malabaricus',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Margens & Vegetação (Rio/Lagoa)',
    baits: ['Artificial', 'Isca Viva', 'Sardinha'],
    hook: 'Anzol Offset #3/0 anti-enrosco ou Sapinho (Frog)',
    minSize: '25 cm',
    bestTide: 'Dias quentes e abafados junto a aguapés e capim',
    tip: 'Predadora de emboscada no raso com dentição afiada. Iscas tipo Frog de borracha passando por cima da vegetação garantem ataques cinematográficos.'
  },
  {
    id: 'dourado-rio',
    name: 'Dourado (Rei do Rio)',
    scientific: 'Salminus brasiliensis',
    photoTaxon: 'Salminus brasiliensis',
    waterType: 'rio',
    regions: ['nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Corredeiras & Canais (Rio)',
    baits: ['Isca Viva', 'Artificial'],
    hook: 'Anzol #5/0 a #7/0 encastoado em aço',
    minSize: '60 cm (Pesque e solte na maioria das bacias)',
    bestTide: 'Águas rápidas e oxigenadas abaixo de pedras e corredeiras',
    tip: 'O Rei do Rio! Na fisgada, mantenha a linha sempre tensa durante os saltos para o anzol não escapar da boca óssea.'
  },
  {
    id: 'pintado',
    name: 'Pintado / Surubim / Cachara',
    scientific: 'Pseudoplatystoma corruscans · fasciatum',
    photoTaxon: 'Pseudoplatystoma corruscans',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: 'Poços & Calha Fundo (Rio)',
    baits: ['Isca Viva', 'Artificial', 'Minhoca de praia'],
    hook: 'Circle Hook ou Maruseigo #6/0 a #8/0',
    minSize: '80 cm',
    bestTide: 'Noite e madrugada na saída de poços fundos do rio',
    tip: 'Gigante de couro das bacias brasileiras. Caça no fundo guiado pelos barbilhões sensíveis; tuvira e lambari vivo são imbatíveis.'
  },
  {
    id: 'tilapia',
    name: 'Tilápia-do-Nilo / Saint Peter',
    scientific: 'Oreochromis niloticus',
    photoTaxon: 'Oreochromis niloticus',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'beira',
    zoneLabel: 'Margens & Barragens (Rio/Açude)',
    baits: ['Massa', 'Minhoca de praia', 'Camarão'],
    hook: 'Chinu #3 a #5 sem farpa',
    minSize: 'Livre (Espécie Exótica)',
    bestTide: 'Horas mais quentes do dia com sol batendo na margem',
    tip: 'Muito abundante nos açudes da Paraíba, Nordeste e represas de todo o país. Bóia fina bem calibrada com massinha ou minhoca é fatal.'
  },
  {
    id: 'tambaqui',
    name: 'Tambaqui / Pacu / Tambacu',
    scientific: 'Colossoma macropomum · Piaractus mesopotamicus',
    photoTaxon: 'Colossoma macropomum',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'fundo',
    zoneLabel: 'Meia-Água & Fundo (Rio/Pesqueiro)',
    baits: ['Massa', 'Camarão', 'Artificial'],
    hook: 'Chinu #7 a #9 de aço forjado (dentes trituradores)',
    minSize: '45 cm a 55 cm',
    bestTide: 'Final da tarde quando frutos e sementes caem na água',
    tip: 'Torpedo de força bruta! Possui dentes semelhantes a molares capazes de amassar anzóis fracos.'
  },
  {
    id: 'piapara',
    name: 'Piapara / Piau / Curimba',
    scientific: 'Megaleporinus obtusidens · Prochilodus lineatus',
    photoTaxon: 'Megaleporinus obtusidens',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste', 'sul'],
    zone: 'canais',
    zoneLabel: 'Canais & Ceva (Rio)',
    baits: ['Massa', 'Minhoca de praia', 'Camarão'],
    hook: 'Maruseigo #10 a #12 ou Chinu #4',
    minSize: '30 cm',
    bestTide: 'Manhã cedo em canais de correnteza média com ceva',
    tip: 'Boca pequena e beliscada muito sutil. Use ponteira de fibra de vidro bem sensível para perceber o toque na massa ou milho.'
  },
  {
    id: 'pirarucu',
    name: 'Pirarucu (Gigante da Amazônia)',
    scientific: 'Arapaima gigas',
    photoTaxon: 'Arapaima gigas',
    waterType: 'rio',
    regions: ['norte', 'nordeste', 'sudeste'],
    zone: 'fundo',
    zoneLabel: 'Lagos & Lagos de Manejo (Rio)',
    baits: ['Isca Viva', 'Sardinha', 'Artificial'],
    hook: 'Circle Hook #8/0 a #10/0 sem farpa',
    minSize: 'Pesque e solte esportivo',
    bestTide: 'Momento em que sobe à superfície para respirar ar atmosférico',
    tip: 'Um dos maiores peixes de água doce do planeta! Arremesse a isca logo à frente da boiada quando ele subir para tomar ar.'
  }
];

export function filterSpeciesCatalog(catalog = SPECIES_CATALOG, { query = '', bait = 'all', zone = 'all', region = 'all', water = 'all' } = {}) {
  const q = normalize(query);
  const b = normalize(bait);
  const w = normalize(water);
  return catalog.filter(item => {
    const itemWater = item.waterType || 'mar';
    const isRioOrDoce = itemWater === 'rio' || item.alsoRio;
    const matchesWater = !w || w === 'all' || itemWater === w || ((w === 'rio' || w === 'doce' || w === 'agua doce' || w === 'aguadoce') && isRioOrDoce);
    const matchesQuery = !q || normalize(item.name).includes(q) || normalize(item.scientific).includes(q) || normalize(item.tip).includes(q) || item.baits.some(x => normalize(x).includes(q));
    const matchesBait = !b || b === 'all' || item.baits.some(x => normalize(x).includes(b));
    const matchesZone = !zone || zone === 'all' || item.zone === zone;
    const matchesRegion = !region || region === 'all' || !Array.isArray(item.regions) || item.regions.includes(region);
    return matchesWater && matchesQuery && matchesBait && matchesZone && matchesRegion;
  });
}

export function computeAchievements(capturesObj = {}, uid = null) {
  const allEntries = Object.values(capturesObj || {}).filter(c => c && typeof c === 'object');
  const communityFish = allEntries.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0);
  const communityMaxWeight = allEntries.reduce((max, c) => Math.max(max, Number(c.weight) || 0), 0);

  const speciesCounts = new Map();
  const spotCounts = new Map();
  for (const c of allEntries) {
    const sp = String(c.species || '').trim();
    const loc = String(c.location || '').trim();
    const qty = Number(c.quantity) || 1;
    if (sp) speciesCounts.set(sp, (speciesCounts.get(sp) || 0) + qty);
    if (loc) spotCounts.set(loc, (spotCounts.get(loc) || 0) + 1);
  }
  const topCommunitySpecies = [...speciesCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
  const topCommunitySpot = [...spotCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  const userEntries = uid ? allEntries.filter(c => c.uid === uid) : [];
  const userFish = userEntries.reduce((sum, c) => sum + (Number(c.quantity) || 0), 0);
  const userTrips = userEntries.length;
  const userMaxWeight = userEntries.reduce((max, c) => Math.max(max, Number(c.weight) || 0), 0);
  const userSpeciesSet = new Set(userEntries.map(c => normalize(c.species)).filter(Boolean));
  const userSpotsSet = new Set(userEntries.map(c => normalize(c.location)).filter(Boolean));
  const userSpeciesMap = new Map();
  let topTrophySpecies = '—';
  let bestWeight = 0;
  for (const c of userEntries) {
    const sp = String(c.species || '').trim();
    const qty = Number(c.quantity) || 1;
    const w = Number(c.weight) || 0;
    if (sp) userSpeciesMap.set(sp, (userSpeciesMap.get(sp) || 0) + qty);
    if (w > bestWeight && sp) {
      bestWeight = w;
      topTrophySpecies = sp;
    }
  }
  const userTopSpecies = [...userSpeciesMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  const badges = [
    {
      id: 'first-catch',
      icon: '🎣',
      title: 'Estreia na Areia',
      description: 'Registrou a 1ª captura no diário',
      unlocked: userTrips >= 1,
      progress: `${Math.min(1, userTrips)}/1 pescaria`
    },
    {
      id: 'tide-master',
      icon: '🌊',
      title: 'Mestre da Maré',
      description: '10 ou mais peixes capturados',
      unlocked: userFish >= 10,
      progress: `${Math.min(10, userFish)}/10 peixes`
    },
    {
      id: 'biodiversity',
      icon: '🐟',
      title: 'Especialista Costeiro',
      description: 'Capturou 3 ou mais espécies diferentes',
      unlocked: userSpeciesSet.size >= 3,
      progress: `${Math.min(3, userSpeciesSet.size)}/3 espécies`
    },
    {
      id: 'heavyweight',
      icon: '⚖️',
      title: 'Troféu de Praia',
      description: 'Registrou pescaria com 2 kg ou mais',
      unlocked: userMaxWeight >= 2,
      progress: userMaxWeight > 0 ? `${userMaxWeight.toLocaleString('pt-BR')} kg / 2 kg` : '0 / 2 kg'
    },
    {
      id: 'explorer',
      icon: '🧭',
      title: 'Explorador do Litoral',
      description: 'Pescou em 3 ou mais praias diferentes',
      unlocked: userSpotsSet.size >= 3,
      progress: `${Math.min(3, userSpotsSet.size)}/3 locais`
    },
    {
      id: 'legend',
      icon: '🏆',
      title: 'Lenda do Surfcasting',
      description: '30 ou mais peixes acumulados no ranking',
      unlocked: userFish >= 30,
      progress: `${Math.min(30, userFish)}/30 peixes`
    }
  ];

  return {
    community: {
      totalFish: communityFish,
      totalRecords: allEntries.length,
      maxWeight: communityMaxWeight,
      topSpecies: topCommunitySpecies,
      topSpot: topCommunitySpot
    },
    personal: {
      totalFish: userFish,
      totalTrips: userTrips,
      maxWeight: userMaxWeight,
      speciesCount: userSpeciesSet.size,
      spotsCount: userSpotsSet.size,
      topSpecies: userTopSpecies,
      topTrophySpecies,
      unlockedMedalsCount: badges.filter(b => b.unlocked).length,
      totalMedalsCount: badges.length
    },
    badges
  };
}


// Links Oficiais de Produção do Mercado Pago (preservados para uso futuro após os testes):
export const PRO_PRODUCTION_PAYMENT_URLS = {
  monthly: 'https://mpago.la/2VrN9v1',
  annual: 'https://mpago.la/2UDPJo9'
};

// Links de Teste do Mercado Pago (ativos para validação e testes das funcionalidades):
export const PRO_TEST_PAYMENT_URLS = {
  monthly: 'https://mpago.la/2GV1Xp1',
  annual: 'https://mpago.la/1vaFTAT'
};

export const PRO_PLANS = {
  annual: {
    id: 'annual',
    name: 'Anual · Clube Pescador PRO',
    priceMonthly: 8.33,
    billingTotal: 99.9,
    durationDays: 365,
    periodLabel: 'por mês (cobrado R$ 99,90/ano)',
    discountBadge: 'MAIS ESCOLHIDO · 44% DE DESCONTO',
    gateway: 'Mercado Pago (PIX ou Cartão em até 12x)',
    paymentUrl: PRO_PRODUCTION_PAYMENT_URLS.annual
  },
  monthly: {
    id: 'monthly',
    name: 'Mensal · Clube Pescador PRO',
    priceMonthly: 14.9,
    billingTotal: 14.9,
    durationDays: 30,
    periodLabel: 'por mês avulso',
    discountBadge: 'SEM FIDELIDADE',
    gateway: 'Mercado Pago (PIX ou Cartão)',
    paymentUrl: PRO_PRODUCTION_PAYMENT_URLS.monthly
  }
};

export function calculateImageDimensions(width, height, maxDimension = 1080) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const limit = Math.max(64, Number(maxDimension) || 1080);
  if (w <= limit && h <= limit) return { width: Math.round(w), height: Math.round(h), scaled: false };
  const ratio = w >= h ? limit / w : limit / h;
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
    scaled: true
  };
}

export function formatCompressionSavings(originalBytes, compressedBytes) {
  const orig = Math.max(1, Number(originalBytes) || 1);
  const comp = Math.max(1, Number(compressedBytes) || 1);
  const savedPct = Math.max(0, Math.min(99, Math.round((1 - comp / orig) * 100)));
  const fmt = bytes => bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `Otimizada p/ S3 (WebP): ${fmt(orig)} → ${fmt(comp)} (-${savedPct}%)`;
}

export function canUseProSocialFeature(sub = {}, now = Date.now()) {
  if (!sub || typeof sub !== 'object') return false;
  if (sub.active !== true) return false;
  if (sub.expiresAt && Number.isFinite(sub.expiresAt) && now >= sub.expiresAt) return false;
  return true;
}

export function getProRemainingDays(sub = {}, now = Date.now()) {
  if (!sub || typeof sub !== 'object' || sub.active !== true) return 0;
  if (!sub.expiresAt || !Number.isFinite(sub.expiresAt)) return 0;
  const diffMs = sub.expiresAt - now;
  if (diffMs <= 0) return 0;
  return Math.max(0, Math.ceil(diffMs / 86400000));
}

export function formatProDurationLabel(sub = {}, now = Date.now()) {
  const rem = sub?.remainingDays ?? getProRemainingDays(sub, now);
  if (rem <= 0) return '0 dias';
  if (sub?.isVitalicio || sub?.planId === 'vip_vitalicio' || rem >= 3000) {
    return 'Vitalício';
  }
  // Se for upgrade Mercado Pago: Mensal (~30 dias) + Anual (+365 dias) acumulado
  if (rem >= 390 && rem < 500) {
    const extraMonths = Math.max(1, Math.round((rem - 365) / 30));
    return `1 ano + ${extraMonths} ${extraMonths === 1 ? 'mês' : 'meses'} (${rem} dias)`;
  }
  if (rem >= 350 && rem < 390) {
    return `1 ano (${rem} dias)`;
  }
  if (rem >= 25 && rem <= 35) {
    return `1 mês (${rem} dias)`;
  }
  return `${rem} dia${rem === 1 ? '' : 's'}`;
}


export const SEO_COASTAL_LOCATIONS = [
  // Nordeste — PE
  { slug: 'recife', keyword: 'Tábua de Maré Recife', name: 'Recife', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Boa Viagem, Pina, Brasília Teimosa, Barra de Jangada', country_code: 'BR', latitude: -8.0539, longitude: -34.8711, volume: '27.1K' },
  { slug: 'porto-de-galinhas', keyword: 'Tábua da Maré Porto de Galinhas', name: 'Porto de Galinhas', admin1: 'Ipojuca, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Muro Alto, Cupe, Maracaípe, Pontal de Maracaípe, Serrambi', country_code: 'BR', latitude: -8.5058, longitude: -35.0003, volume: '6.6K' },
  { slug: 'gaibu', keyword: 'Tábua da Maré Gaibu', name: 'Praia de Gaibu', admin1: 'Cabo de Santo Agostinho, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Gaibu, Calhetas, Enseada dos Corais, Paiva, Suape', country_code: 'BR', latitude: -8.3297, longitude: -34.9467, volume: '590' },
  { slug: 'olinda', keyword: 'Tábua da Maré Olinda', name: 'Olinda', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Bairro Novo, Casa Caiada, Rio Doce, Pau Amarelo', country_code: 'BR', latitude: -7.9986, longitude: -34.845, volume: '1.6K' },
  { slug: 'itamaraca', keyword: 'Tábua da Maré Itamaracá', name: 'Ilha de Itamaracá', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Forte Orange, Coroa do Avião, Pilar, Sossego, Jaguaribe', country_code: 'BR', latitude: -7.7478, longitude: -34.8256, volume: '2.1K' },
  { slug: 'tamandare', keyword: 'Tábua da Maré Tamandaré e Carneiros', name: 'Tamandaré', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Praia dos Carneiros, Campas, Boca da Barra, Forte de Tamandaré', country_code: 'BR', latitude: -8.7597, longitude: -35.1047, volume: '2.4K' },
  { slug: 'sao-jose-da-coroa-grande', keyword: 'Tábua da Maré São José da Coroa Grande', name: 'São José da Coroa Grande', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Coroa Grande, Várzea do Una, Gravatá', country_code: 'BR', latitude: -8.8978, longitude: -35.1478, volume: '1.1K' },
  { slug: 'fernando-de-noronha', keyword: 'Tábua da Maré Fernando de Noronha', name: 'Fernando de Noronha', admin1: 'Pernambuco, PE', uf: 'PE', macroRegion: 'Nordeste', beaches: 'Porto de Santo Antônio, Cacimba do Padre, Sancho, Sueste', country_code: 'BR', latitude: -3.8372, longitude: -32.4033, volume: '1.3K' },
  // Nordeste — BA
  { slug: 'salvador', keyword: 'Tábua de Maré Salvador', name: 'Salvador', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Itapuã, Stella Maris, Flamengo, Rio Vermelho, Barra, Ribeira', country_code: 'BR', latitude: -12.9714, longitude: -38.5014, volume: '22.2K' },
  { slug: 'vera-cruz', keyword: 'Tábua da Maré Vera Cruz', name: 'Vera Cruz', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Mar Grande, Ponta de Areia, Barra do Gil, Tairu, Cacha Pregos', country_code: 'BR', latitude: -12.9603, longitude: -38.6086, volume: '350' },
  { slug: 'porto-seguro', keyword: 'Tábua da Maré Porto Seguro', name: 'Porto Seguro', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Taperapuã, Arraial d’Ajuda, Trancoso, Caraíva, Coroa Vermelha', country_code: 'BR', latitude: -16.4497, longitude: -39.0647, volume: '4.4K' },
  { slug: 'ilheus', keyword: 'Tábua da Maré Ilhéus', name: 'Ilhéus', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Praia dos Milionários, Olivença, Back Door, Praia do Norte', country_code: 'BR', latitude: -14.7889, longitude: -39.0494, volume: '3.6K' },
  { slug: 'itacare', keyword: 'Tábua da Maré Itacaré', name: 'Itacaré', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Tiririca, Itacarezinho, Engenhoca, Jeribucaçu, Concha', country_code: 'BR', latitude: -14.2775, longitude: -38.9967, volume: '2.9K' },
  { slug: 'morro-de-sao-paulo', keyword: 'Tábua da Maré Morro de São Paulo', name: 'Morro de São Paulo', admin1: 'Cairu, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Primeira a Quarta Praia, Garapuá, Boipeba, Gamboa', country_code: 'BR', latitude: -13.3769, longitude: -38.9144, volume: '5.4K' },
  { slug: 'praia-do-forte', keyword: 'Tábua da Maré Praia do Forte', name: 'Praia do Forte', admin1: 'Mata de São João, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Papa-Gente, Imbassaí, Costa do Sauípe, Santo Antônio', country_code: 'BR', latitude: -12.5767, longitude: -38.0022, volume: '3.1K' },
  { slug: 'camamu', keyword: 'Tábua da Maré Camamu e Barra Grande', name: 'Camamu', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Barra Grande, Taipu de Fora, Ponta do Mutá, Península de Maraú', country_code: 'BR', latitude: -13.945, longitude: -39.1039, volume: '2.2K' },
  { slug: 'canavieiras', keyword: 'Tábua da Maré Canavieiras', name: 'Canavieiras', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Ilha de Atalaia, Barra Velha, Costa, Patipe', country_code: 'BR', latitude: -15.675, longitude: -38.9472, volume: '1.2K' },
  { slug: 'caravelas', keyword: 'Tábua da Maré Caravelas e Prado', name: 'Caravelas', admin1: 'Bahia, BA', uf: 'BA', macroRegion: 'Nordeste', beaches: 'Grauçá, Barra de Caravelas, Cumuruxatiba, Prado, Abrolhos', country_code: 'BR', latitude: -17.7319, longitude: -39.2656, volume: '1.1K' },
  // Nordeste — RN
  { slug: 'natal', keyword: 'Tábua de Maré Natal', name: 'Natal', admin1: 'Rio Grande do Norte, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Ponta Negra, Via Costeira, Redinha, Forte, Cotovelo, Pirangi', country_code: 'BR', latitude: -5.7792, longitude: -35.2047, volume: '14.8K' },
  { slug: 'pipa', keyword: 'Tábua da Maré Pipa', name: 'Praia da Pipa', admin1: 'Tibau do Sul, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Baía dos Golfinhos, Praia do Amor, Madeiro, Cacimbinhas, Barra do Cunhaú', country_code: 'BR', latitude: -6.2294, longitude: -35.0489, volume: '4.1K' },
  { slug: 'sao-miguel-do-gostoso', keyword: 'Tábua da Maré São Miguel do Gostoso', name: 'São Miguel do Gostoso', admin1: 'Rio Grande do Norte, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Ponta do Santo Cristo, Tourinhos, Cardeiro, Xêpa', country_code: 'BR', latitude: -5.125, longitude: -35.6378, volume: '2.3K' },
  { slug: 'macau', keyword: 'Tábua da Maré Macau', name: 'Macau', admin1: 'Rio Grande do Norte, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Camapum, Barreiras, Diogo Lopes, Soledade', country_code: 'BR', latitude: -5.1117, longitude: -36.6342, volume: '1.5K' },
  { slug: 'areia-branca', keyword: 'Tábua da Maré Areia Branca', name: 'Areia Branca', admin1: 'Rio Grande do Norte, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Upanema, Ponta do Mel, São Cristóvão, Morro Pintado, Tibau', country_code: 'BR', latitude: -4.9542, longitude: -37.1356, volume: '1.8K' },
  { slug: 'guamare', keyword: 'Tábua da Maré Guamaré', name: 'Guamaré', admin1: 'Rio Grande do Norte, RN', uf: 'RN', macroRegion: 'Nordeste', beaches: 'Aratuá, Minhoto, Galinhos, Caiçara do Norte', country_code: 'BR', latitude: -5.1067, longitude: -36.3183, volume: '1.1K' },
  // Nordeste — PB
  { slug: 'joao-pessoa', keyword: 'Tábua da Maré em João Pessoa', name: 'João Pessoa', admin1: 'Paraíba, PB', uf: 'PB', macroRegion: 'Nordeste', beaches: 'Bessa, Manaíra, Tambaú, Cabo Branco, Seixas, Penha, Barra de Gramame', country_code: 'BR', latitude: -7.115, longitude: -34.8631, volume: '15.7K' },
  { slug: 'cabedelo', keyword: 'Tábua da Maré Cabedelo', name: 'Cabedelo', admin1: 'Paraíba, PB', uf: 'PB', macroRegion: 'Nordeste', beaches: 'Intermares, Poço, Camboinha, Formosa, Miramar, Costinha', country_code: 'BR', latitude: -7.0319, longitude: -34.8375, volume: '2.9K' },
  { slug: 'lucena', keyword: 'Tábua da Maré Lucena', name: 'Lucena', admin1: 'Paraíba, PB', uf: 'PB', macroRegion: 'Nordeste', beaches: 'Costinha, Fagundes, Ponta de Lucena, Bonsucesso, Camaçari', country_code: 'BR', latitude: -6.8986, longitude: -34.8761, volume: '1.2K' },
  { slug: 'conde', keyword: 'Tábua da Maré Conde e Jacumã', name: 'Conde', admin1: 'Paraíba, PB', uf: 'PB', macroRegion: 'Nordeste', beaches: 'Jacumã, Coqueirinho, Tambaba, Tabatinga, Carapibus, Arapuca', country_code: 'BR', latitude: -7.2839, longitude: -34.8019, volume: '1.8K' },
  { slug: 'baia-da-traicao', keyword: 'Tábua da Maré Baía da Traição', name: 'Baía da Traição', admin1: 'Paraíba, PB', uf: 'PB', macroRegion: 'Nordeste', beaches: 'Prainha, Coqueirinho do Norte, Barra de Camaratuba, Trincheiras', country_code: 'BR', latitude: -6.6889, longitude: -34.9344, volume: '1.4K' },
  // Nordeste — AL
  { slug: 'maceio', keyword: 'Tábua da Maré Maceió', name: 'Maceió', admin1: 'Alagoas, AL', uf: 'AL', macroRegion: 'Nordeste', beaches: 'Pajuçara, Ponta Verde, Jatiúca, Ipioca, Guaxuma, Cruz das Almas', country_code: 'BR', latitude: -9.6658, longitude: -35.735, volume: '2.4K' },
  { slug: 'maragogi', keyword: 'Tábua da Maré Maragogi', name: 'Maragogi', admin1: 'Alagoas, AL', uf: 'AL', macroRegion: 'Nordeste', beaches: 'Antunes, Barra Grande, Burgalhau, Ponta de Mangue, Peroba', country_code: 'BR', latitude: -9.0122, longitude: -35.2225, volume: '2.9K' },
  { slug: 'barra-de-sao-miguel', keyword: 'Tábua da Maré Barra de São Miguel', name: 'Barra de São Miguel', admin1: 'Alagoas, AL', uf: 'AL', macroRegion: 'Nordeste', beaches: 'Praia do Gunga, Niquim, Conchas, Praia do Francês', country_code: 'BR', latitude: -9.8403, longitude: -35.9081, volume: '1.9K' },
  { slug: 'sao-miguel-dos-milagres', keyword: 'Tábua da Maré São Miguel dos Milagres', name: 'São Miguel dos Milagres', admin1: 'Alagoas, AL', uf: 'AL', macroRegion: 'Nordeste', beaches: 'Toque, Porto da Rua, Patacho, Riacho, Marceneiro', country_code: 'BR', latitude: -9.2667, longitude: -35.3731, volume: '720' },
  { slug: 'japaratinga', keyword: 'Tábua da Maré Japaratinga', name: 'Japaratinga', admin1: 'Alagoas, AL', uf: 'AL', macroRegion: 'Nordeste', beaches: 'Bitingui, Barreiras do Boqueirão, Pontal, Boqueirão', country_code: 'BR', latitude: -9.0886, longitude: -35.2586, volume: '1.4K' },
  // Nordeste — CE, SE, MA, PI
  { slug: 'fortaleza', keyword: 'Tábua da Maré Fortaleza', name: 'Fortaleza', admin1: 'Ceará, CE', uf: 'CE', macroRegion: 'Nordeste', beaches: 'Praia do Futuro, Iracema, Meireles, Mucuripe, Sabiaguaba, Barra do Ceará', country_code: 'BR', latitude: -3.715, longitude: -38.4767, volume: '18.1K' },
  { slug: 'jericoacoara', keyword: 'Tábua da Maré Jericoacoara', name: 'Jericoacoara', admin1: 'Jijoca de Jericoacoara, CE', uf: 'CE', macroRegion: 'Nordeste', beaches: 'Malhada, Preá, Mangue Seco, Tatajuba', country_code: 'BR', latitude: -2.7961, longitude: -40.5142, volume: '4.8K' },
  { slug: 'canoa-quebrada', keyword: 'Tábua da Maré Canoa Quebrada', name: 'Canoa Quebrada', admin1: 'Aracati, CE', uf: 'CE', macroRegion: 'Nordeste', beaches: 'Majorlândia, Quixaba, Ponta Grossa, Redonda', country_code: 'BR', latitude: -4.5247, longitude: -37.7056, volume: '2.7K' },
  { slug: 'cumbuco', keyword: 'Tábua da Maré Cumbuco e Caucaia', name: 'Praia do Cumbuco', admin1: 'Caucaia, CE', uf: 'CE', macroRegion: 'Nordeste', beaches: 'Cumbuco, Icaraí, Tabuba, Pacheco, Taíba, Paracuru', country_code: 'BR', latitude: -3.6272, longitude: -38.7269, volume: '2.1K' },
  { slug: 'camocim', keyword: 'Tábua da Maré Camocim', name: 'Camocim', admin1: 'Ceará, CE', uf: 'CE', macroRegion: 'Nordeste', beaches: 'Ilha do Amor, Maceió, Barreiras, Bitupitá', country_code: 'BR', latitude: -2.9022, longitude: -40.8411, volume: '1.5K' },
  { slug: 'aracaju', keyword: 'Tábua da Maré Aracaju', name: 'Aracaju', admin1: 'Sergipe, SE', uf: 'SE', macroRegion: 'Nordeste', beaches: 'Atalaia, Aruana, Mosqueiro, Náufragos, Robalo, Coroa do Meio', country_code: 'BR', latitude: -10.9125, longitude: -37.0481, volume: '8.1K' },
  { slug: 'sao-luis', keyword: 'Tábua da Maré São Luís', name: 'São Luís', admin1: 'Maranhão, MA', uf: 'MA', macroRegion: 'Nordeste', beaches: 'Calhau, Ponta d’Areia, São Marcos, Olho d’Água, Araçagi', country_code: 'BR', latitude: -2.5307, longitude: -44.3068, volume: '8.8K' },
  { slug: 'sao-jose-de-ribamar', keyword: 'Tábua da Maré São José de Ribamar', name: 'São José de Ribamar', admin1: 'Maranhão, MA', uf: 'MA', macroRegion: 'Nordeste', beaches: 'Panaquatira, Caúra, Meio, Araçagi, Ponta Verde', country_code: 'BR', latitude: -2.5619, longitude: -44.0539, volume: '590' },
  { slug: 'tutoia', keyword: 'Tábua da Maré Tutóia', name: 'Tutóia', admin1: 'Maranhão, MA', uf: 'MA', macroRegion: 'Nordeste', beaches: 'Pequenos Lençóis, Arpoador, Barra, Paulino Neves, Atins', country_code: 'BR', latitude: -2.7619, longitude: -42.2744, volume: '1.2K' },
  { slug: 'luis-correia', keyword: 'Tábua da Maré Luís Correia', name: 'Luís Correia', admin1: 'Piauí, PI', uf: 'PI', macroRegion: 'Nordeste', beaches: 'Atalaia, Coqueiro, Macapá, Maramar, Barra Grande, Pedra do Sal', country_code: 'BR', latitude: -2.8819, longitude: -41.6681, volume: '3.4K' },
  // Sudeste — ES
  { slug: 'vitoria', keyword: 'Tábua de Maré Vitória', name: 'Vitória', admin1: 'Espírito Santo, ES', uf: 'ES', macroRegion: 'Sudeste', beaches: 'Camburi, Curva da Jurema, Ilha do Boi, Ilha do Frade', country_code: 'BR', latitude: -20.3222, longitude: -40.3375, volume: '2.4K' },
  { slug: 'vila-velha', keyword: 'Tábua de Maré Vila Velha', name: 'Vila Velha', admin1: 'Espírito Santo, ES', uf: 'ES', macroRegion: 'Sudeste', beaches: 'Praia da Costa, Itapoã, Itaparica, Barra do Jucu, Ponta da Fruta', country_code: 'BR', latitude: -20.3297, longitude: -40.2925, volume: '1.9K' },
  { slug: 'guarapari', keyword: 'Tábua da Maré Guarapari', name: 'Guarapari', admin1: 'Espírito Santo, ES', uf: 'ES', macroRegion: 'Sudeste', beaches: 'Praia do Morro, Castanheiras, Meaípe, Setiba, Bacutia, Enseada Azul', country_code: 'BR', latitude: -20.6711, longitude: -40.4981, volume: '3.2K' },
  { slug: 'conceicao-da-barra', keyword: 'Tábua da Maré Conceição da Barra e Itaúnas', name: 'Conceição da Barra', admin1: 'Espírito Santo, ES', uf: 'ES', macroRegion: 'Sudeste', beaches: 'Itaúnas, Guaxindiba, Riacho Doce, Guriri (São Mateus)', country_code: 'BR', latitude: -18.5919, longitude: -39.7322, volume: '1.3K' },
  { slug: 'marataizes', keyword: 'Tábua da Maré Marataízes e Piúma', name: 'Marataízes', admin1: 'Espírito Santo, ES', uf: 'ES', macroRegion: 'Sudeste', beaches: 'Praia Central, Lagoa do Siri, Barra do Itapemirim, Piúma, Anchieta', country_code: 'BR', latitude: -21.0433, longitude: -40.8244, volume: '1.4K' },
  // Sudeste — RJ
  { slug: 'rio-de-janeiro', keyword: 'Tábua da Maré Rio de Janeiro', name: 'Rio de Janeiro', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Copacabana, Ipanema, Barra da Tijuca, Recreio, Grumari, Baía de Guanabara', country_code: 'BR', latitude: -22.9064, longitude: -43.1822, volume: '12.5K' },
  { slug: 'niteroi', keyword: 'Tábua da Maré Niterói', name: 'Niterói', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Itacoatiara, Itaipu, Piratininga, Camboinhas, Icaraí, Jurujuba', country_code: 'BR', latitude: -22.9035, longitude: -43.1111, volume: '2.8K' },
  { slug: 'cabo-frio', keyword: 'Tábua da Maré Cabo Frio', name: 'Cabo Frio', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Praia do Forte, Peró, Conchas, Foguete, Dunas', country_code: 'BR', latitude: -22.8894, longitude: -42.0286, volume: '4.5K' },
  { slug: 'arraial-do-cabo', keyword: 'Tábua da Maré Arraial do Cabo', name: 'Arraial do Cabo', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Praia Grande, Prainha, Pontal do Atalaia, Forno, Massambaba', country_code: 'BR', latitude: -22.9661, longitude: -42.0278, volume: '3.9K' },
  { slug: 'buzios', keyword: 'Tábua da Maré Búzios', name: 'Armação dos Búzios', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Geribá, Ferradura, João Fernandes, Tucuns, Manguinhos, Rasa', country_code: 'BR', latitude: -22.7469, longitude: -41.8817, volume: '2.6K' },
  { slug: 'angra-dos-reis', keyword: 'Tábua da Maré Angra dos Reis e Ilha Grande', name: 'Angra dos Reis', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Ilha Grande, Abraão, Lopes Mendes, Frade, Mambucaba', country_code: 'BR', latitude: -23.0111, longitude: -44.3186, volume: '4.1K' },
  { slug: 'paraty', keyword: 'Tábua da Maré Paraty', name: 'Paraty', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Trindade, Jabaquara, Paraty-Mirim, São Gonçalo, Tarituba', country_code: 'BR', latitude: -23.2178, longitude: -44.7131, volume: '2.3K' },
  { slug: 'macae', keyword: 'Tábua da Maré Macaé e Rio das Ostras', name: 'Macaé', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Cavaleiros, Pecado, Imbetiba, Sana, Costa Azul (Rio das Ostras)', country_code: 'BR', latitude: -22.3842, longitude: -41.7719, volume: '2.1K' },
  { slug: 'saquarema', keyword: 'Tábua da Maré Saquarema e Maricá', name: 'Saquarema', admin1: 'Rio de Janeiro, RJ', uf: 'RJ', macroRegion: 'Sudeste', beaches: 'Itaúna, Vila, Jaconé, Vilatur, Ponta Negra (Maricá)', country_code: 'BR', latitude: -22.92, longitude: -42.5103, volume: '1.9K' },
  // Sudeste — SP
  { slug: 'santos', keyword: 'Tábua da Maré Santos', name: 'Santos', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Ponta da Praia, Gonzaga, Boqueirão, Embaré, José Menino', country_code: 'BR', latitude: -23.9618, longitude: -46.3322, volume: '8.2K' },
  { slug: 'praia-grande-sp', keyword: 'Tábua da Maré Praia Grande SP', name: 'Praia Grande', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Boqueirão, Canto do Forte, Guilhermina, Aviação, Ocian, Solemar', country_code: 'BR', latitude: -24.0058, longitude: -46.4028, volume: '3.5K' },
  { slug: 'sao-vicente', keyword: 'Tábua da Maré São Vicente', name: 'São Vicente', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Itararé, Gonzaguinha, Milionários, Paranapuã', country_code: 'BR', latitude: -23.9631, longitude: -46.3919, volume: '1.8K' },
  { slug: 'guaruja', keyword: 'Tábua da Maré Guarujá', name: 'Guarujá', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Enseada, Pitangueiras, Astúrias, Tombo, Pernambuco, Perequê, Guaiúba', country_code: 'BR', latitude: -23.9931, longitude: -46.2564, volume: '5.1K' },
  { slug: 'ubatuba', keyword: 'Tábua da Maré Ubatuba', name: 'Ubatuba', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Praia Grande, Itamambuca, Toninhas, Maranduba, Lázaro, Félix', country_code: 'BR', latitude: -23.4339, longitude: -45.0839, volume: '6.4K' },
  { slug: 'sao-sebastiao', keyword: 'Tábua da Maré São Sebastião', name: 'São Sebastião', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Maresias, Juquehy, Boiçucanga, Camburi, Baleia, Barequeçaba', country_code: 'BR', latitude: -23.8111, longitude: -45.4014, volume: '4.9K' },
  { slug: 'ilhabela', keyword: 'Tábua da Maré Ilhabela', name: 'Ilhabela', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Curral, Castelhanos, Bonete, Feiticeira, Perequê, Jabaquara', country_code: 'BR', latitude: -23.7781, longitude: -45.3581, volume: '3.7K' },
  { slug: 'caraguatatuba', keyword: 'Tábua da Maré Caraguatatuba', name: 'Caraguatatuba', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Martim de Sá, Massaguaçu, Cocanha, Mococa, Tabatinga', country_code: 'BR', latitude: -23.6203, longitude: -45.4131, volume: '3.2K' },
  { slug: 'bertioga', keyword: 'Tábua da Maré Bertioga', name: 'Bertioga', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Enseada, Riviera de São Lourenço, Boracéia, Guaratuba, Indaiá', country_code: 'BR', latitude: -23.8547, longitude: -46.1383, volume: '3.4K' },
  { slug: 'itanhaem', keyword: 'Tábua da Maré Itanhaém e Mongaguá', name: 'Itanhaém', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Cibratel, Suarão, Sonho, Gaivotas, Agenor de Campos (Mongaguá)', country_code: 'BR', latitude: -24.1831, longitude: -46.7889, volume: '2.9K' },
  { slug: 'peruibe', keyword: 'Tábua da Maré Peruíbe', name: 'Peruíbe', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Guaraú, Costão, Ruínas, Barra do Una, Centro', country_code: 'BR', latitude: -24.32, longitude: -46.9983, volume: '2.4K' },
  { slug: 'cananeia', keyword: 'Tábua da Maré Cananéia e Ilha Comprida', name: 'Cananéia', admin1: 'São Paulo, SP', uf: 'SP', macroRegion: 'Sudeste', beaches: 'Ilha do Cardoso, Marujá, Ilha Comprida, Iguape, Lagamar', country_code: 'BR', latitude: -25.0147, longitude: -47.9267, volume: '2.8K' },
  // Sul — PR, SC, RS
  { slug: 'paranagua', keyword: 'Tábua da Maré Paranaguá e Ilha do Mel', name: 'Paranaguá', admin1: 'Paraná, PR', uf: 'PR', macroRegion: 'Sul', beaches: 'Ilha do Mel, Encantadas, Brasília, Pontal do Sul, Baía de Paranaguá', country_code: 'BR', latitude: -25.5025, longitude: -48.5228, volume: '4.6K' },
  { slug: 'guaratuba', keyword: 'Tábua da Maré Guaratuba e Matinhos', name: 'Guaratuba', admin1: 'Paraná, PR', uf: 'PR', macroRegion: 'Sul', beaches: 'Caieiras, Prainha, Brejatuba, Caiobá (Matinhos), Baía de Guaratuba', country_code: 'BR', latitude: -25.8828, longitude: -48.5747, volume: '3.8K' },
  { slug: 'florianopolis', keyword: 'Tábua da Maré Florianópolis', name: 'Florianópolis', admin1: 'Santa Catarina, SC', uf: 'SC', macroRegion: 'Sul', beaches: 'Joaquina, Campeche, Barra da Lagoa, Ingleses, Moçambique, Canasvieiras', country_code: 'BR', latitude: -27.5969, longitude: -48.5556, volume: '11.4K' },
  { slug: 'sao-francisco-do-sul', keyword: 'Tábua da Maré São Francisco do Sul', name: 'São Francisco do Sul', admin1: 'Santa Catarina, SC', uf: 'SC', macroRegion: 'Sul', beaches: 'Enseada, Ubatuba, Itaguaçu, Prainha, Forte, Babitonga', country_code: 'BR', latitude: -26.2433, longitude: -48.6383, volume: '3.1K' },
  { slug: 'balneario-camboriu', keyword: 'Tábua da Maré Balneário Camboriú e Itajaí', name: 'Balneário Camboriú', admin1: 'Santa Catarina, SC', uf: 'SC', macroRegion: 'Sul', beaches: 'Praia Central, Laranjeiras, Estaleiro, Brava, Cabeçudas (Itajaí)', country_code: 'BR', latitude: -26.9906, longitude: -48.6347, volume: '5.2K' },
  { slug: 'bombinhas', keyword: 'Tábua da Maré Bombinhas e Porto Belo', name: 'Bombinhas', admin1: 'Santa Catarina, SC', uf: 'SC', macroRegion: 'Sul', beaches: 'Mariscal, Canto Grande, Quatro Ilhas, Bombas, Zimbros', country_code: 'BR', latitude: -27.1419, longitude: -48.515, volume: '2.9K' },
  { slug: 'imbituba', keyword: 'Tábua da Maré Imbituba, Garopaba e Laguna', name: 'Imbituba', admin1: 'Santa Catarina, SC', uf: 'SC', macroRegion: 'Sul', beaches: 'Praia do Rosa, Vila, Ribanceira, Ferrugem (Garopaba), Mar Grosso (Laguna)', country_code: 'BR', latitude: -28.2311, longitude: -48.6514, volume: '2.7K' },
  { slug: 'rio-grande', keyword: 'Tábua da Maré Rio Grande e Praia do Cassino', name: 'Rio Grande', admin1: 'Rio Grande do Sul, RS', uf: 'RS', macroRegion: 'Sul', beaches: 'Praia do Cassino, Molhes da Barra, São José do Norte, Hermenegildo', country_code: 'BR', latitude: -32.0417, longitude: -52.0986, volume: '3.9K' },
  { slug: 'tramandai', keyword: 'Tábua da Maré Tramandaí, Imbé e Torres', name: 'Tramandaí', admin1: 'Rio Grande do Sul, RS', uf: 'RS', macroRegion: 'Sul', beaches: 'Barra de Tramandaí, Imbé, Capão da Canoa, Atlântida, Torres, Cidreira', country_code: 'BR', latitude: -29.985, longitude: -50.1331, volume: '3.4K' },
  // Norte — PA, AP
  { slug: 'belem', keyword: 'Tábua da Maré Belém e Mosqueiro', name: 'Belém', admin1: 'Pará, PA', uf: 'PA', macroRegion: 'Norte', beaches: 'Ilha de Mosqueiro, Outeiro, Cotijuba, Icoaraci, Baía do Guajará', country_code: 'BR', latitude: -1.4486, longitude: -48.4978, volume: '9.4K' },
  { slug: 'salinopolis', keyword: 'Tábua da Maré Salinópolis (Salinas)', name: 'Salinópolis', admin1: 'Pará, PA', uf: 'PA', macroRegion: 'Norte', beaches: 'Atalaia, Farol Velho, Maçarico, Corvina, Algodoal, Ajuruteua (Bragança)', country_code: 'BR', latitude: -0.6139, longitude: -47.3561, volume: '6.8K' },
  { slug: 'macapa', keyword: 'Tábua da Maré Macapá e Santana', name: 'Macapá', admin1: 'Amapá, AP', uf: 'AP', macroRegion: 'Norte', beaches: 'Fazendinha, Porto de Santana, Trapiche Eliezer Levy, Bailique', country_code: 'BR', latitude: 0.0356, longitude: -51.0705, volume: '2.6K' }
];

export function slugifyLocation(name = '', admin1 = '') {
  const raw = String(name || 'joao-pessoa')
    .replace(/\(.*?\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (raw === 'praia-grande' && /sp|sao paulo|são paulo/i.test(admin1)) return 'praia-grande-sp';
  return raw || 'joao-pessoa';
}

export function resolveSeoLocationBySlug(slug = '') {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return null;
  const exact = SEO_COASTAL_LOCATIONS.find(loc => loc.slug === clean);
  if (exact) return exact;
  const preset = PRESET_SPOTS.find(p => p.id === clean || slugifyLocation(p.name, p.admin1) === clean);
  if (preset) return preset;
  const fuzzy = SEO_COASTAL_LOCATIONS.find(loc => loc.slug.includes(clean) || clean.includes(loc.slug));
  return fuzzy || null;
}

export function resolveLocationByQuery(query = '') {
  const clean = String(query || '').trim();
  if (!clean) return null;
  const norm = normalize(clean);

  // 1. Tenta match direto em PRESET_SPOTS
  for (const preset of PRESET_SPOTS) {
    const pNameNorm = normalize(preset.name);
    const pAdminNorm = normalize(preset.admin1 || '');
    if (norm.includes(pNameNorm) || pNameNorm.includes(norm) || (preset.id && norm.includes(preset.id))) {
      return preset;
    }
    if (pAdminNorm && norm.includes(pAdminNorm)) {
      return preset;
    }
  }

  // 2. Tenta match em SEO_COASTAL_LOCATIONS
  for (const seoLoc of SEO_COASTAL_LOCATIONS) {
    const sNameNorm = normalize(seoLoc.name);
    const sAdminNorm = normalize(seoLoc.admin1 || '');
    const sSlugNorm = normalize(seoLoc.slug || '');
    if (norm.includes(sNameNorm) || sNameNorm.includes(norm) || norm.includes(sSlugNorm)) {
      return seoLoc;
    }
    if (sAdminNorm && norm.includes(sAdminNorm)) {
      return seoLoc;
    }
  }

  // 3. Tenta resolver por slug
  const bySlug = resolveSeoLocationBySlug(clean);
  if (bySlug) return bySlug;

  return null;
}

export const COASTAL_ALIASES = [
  // SP
  { keys: ['sp', 'sao paulo', 'são paulo', 'santos', 'baixada santista'], spot: { name: 'Santos (Porto & Praias)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.9619, longitude: -46.3042 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'sao sebastiao', 'são sebastião', 'litoral norte'], spot: { name: 'São Sebastião (Litoral Norte)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.8111, longitude: -45.4014 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'guaruja', 'guarujá'], spot: { name: 'Guarujá (Praia da Enseada)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.9931, longitude: -46.2564 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'ubatuba'], spot: { name: 'Ubatuba (Itamambuca / Grande)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.4339, longitude: -45.0839 } },
  { keys: ['sp', 'sao paulo', 'são paulo', 'ilhabela'], spot: { name: 'Ilhabela (Litoral Norte)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.7781, longitude: -45.3581 } },
  { keys: ['sp', 'praia grande'], spot: { name: 'Praia Grande (Boqueirão)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -24.0058, longitude: -46.4028 } },
  { keys: ['sp', 'bertioga'], spot: { name: 'Bertioga (Riviera)', admin1: 'São Paulo, SP', country_code: 'BR', latitude: -23.8547, longitude: -46.1383 } },
  // RJ
  { keys: ['rj', 'rio', 'rio de janeiro', 'copacabana', 'maracana', 'guanabara'], spot: { name: 'Rio de Janeiro (Copacabana)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9064, longitude: -43.1822 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'arraial', 'arraial do cabo', 'buzios', 'búzios', 'cabo frio', 'regiao dos lagos'], spot: { name: 'Arraial do Cabo / Búzios', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9661, longitude: -42.0278 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'angra', 'angra dos reis', 'ilha grande', 'paraty'], spot: { name: 'Angra dos Reis / Ilha Grande', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -23.0111, longitude: -44.3186 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'niteroi', 'niterói', 'itaipu', 'icarai'], spot: { name: 'Niterói (Icaraí / Itaipu)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.9035, longitude: -43.1111 } },
  { keys: ['rj', 'rio', 'rio de janeiro', 'macae', 'macaé', 'imbetiba'], spot: { name: 'Macaé (Terminal de Imbetiba)', admin1: 'Rio de Janeiro, RJ', country_code: 'BR', latitude: -22.3842, longitude: -41.7719 } },
  // PE
  { keys: ['pe', 'recife', 'pernambuco', 'boa viagem'], spot: { name: 'Recife (Boa Viagem / Porto)', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -8.0539, longitude: -34.8711 } },
  { keys: ['pe', 'suape', 'porto de galinhas', 'pernambuco', 'ipojuca'], spot: { name: 'Porto de Galinhas / Suape', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -8.5058, longitude: -35.0003 } },
  { keys: ['pe', 'noronha', 'fernando de noronha'], spot: { name: 'Fernando de Noronha', admin1: 'Pernambuco, PE', country_code: 'BR', latitude: -3.8372, longitude: -32.4033 } },
  // BA
  { keys: ['ba', 'salvador', 'bahia', 'barra', 'rio vermelho', 'itapua'], spot: { name: 'Salvador (Farol da Barra / Itapuã)', admin1: 'Bahia, BA', country_code: 'BR', latitude: -12.9714, longitude: -38.5014 } },
  { keys: ['ba', 'ilheus', 'ilhéus', 'bahia'], spot: { name: 'Ilhéus (Porto do Malhado)', admin1: 'Bahia, BA', country_code: 'BR', latitude: -14.7828, longitude: -39.0292 } },
  // SC
  { keys: ['sc', 'florianopolis', 'florianópolis', 'floripa', 'santa catarina'], spot: { name: 'Florianópolis (Joaquina / Campeche)', admin1: 'Santa Catarina, SC', country_code: 'BR', latitude: -27.5969, longitude: -48.5556 } },
  { keys: ['sc', 'itajai', 'itajaí', 'balneario camboriu', 'camboriu'], spot: { name: 'Porto de Itajaí / Balneário', admin1: 'Santa Catarina, SC', country_code: 'BR', latitude: -26.9111, longitude: -48.6583 } },
  // RN
  { keys: ['rn', 'natal', 'rio grande do norte', 'ponta negra'], spot: { name: 'Natal (Ponta Negra / Porto)', admin1: 'Rio Grande do Norte, RN', country_code: 'BR', latitude: -5.7792, longitude: -35.2047 } },
  { keys: ['rn', 'pipa', 'tibau do sul'], spot: { name: 'Pipa (Tibau do Sul)', admin1: 'Rio Grande do Norte, RN', country_code: 'BR', latitude: -6.2294, longitude: -35.0489 } },
  // CE
  { keys: ['ce', 'fortaleza', 'ceara', 'ceará', 'mucuripe', 'iracema'], spot: { name: 'Fortaleza (Porto de Mucuripe)', admin1: 'Ceará, CE', country_code: 'BR', latitude: -3.7150, longitude: -38.4767 } },
  // ES
  { keys: ['es', 'vitoria', 'vitória', 'espirito santo', 'espírito santo'], spot: { name: 'Vitória (Praia de Camburi)', admin1: 'Espírito Santo, ES', country_code: 'BR', latitude: -20.3222, longitude: -40.3375 } },
  { keys: ['es', 'guarapari'], spot: { name: 'Guarapari', admin1: 'Espírito Santo, ES', country_code: 'BR', latitude: -20.6711, longitude: -40.4981 } },
  // PB
  { keys: ['pb', 'joao pessoa', 'joão pessoa', 'paraiba', 'paraíba', 'bessa'], spot: { name: 'Praia do Bessa (João Pessoa)', admin1: 'Paraíba, PB', country_code: 'BR', latitude: -7.0633, longitude: -34.8428 } },
  { keys: ['pb', 'cabedelo', 'intermares', 'poco'], spot: { name: 'Intermares (Cabedelo)', admin1: 'Cabedelo, PB', country_code: 'BR', latitude: -7.0319, longitude: -34.8375 } },
  // AL
  { keys: ['al', 'maceio', 'alagoas', 'pajuçara'], spot: { name: 'Maceió (Pajuçara)', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.6658, longitude: -35.7350 } },
  { keys: ['al', 'maragogi'], spot: { name: 'Maragogi', admin1: 'Alagoas, AL', country_code: 'BR', latitude: -9.0122, longitude: -35.2225 } },
  // Austrália
  { keys: ['australia', 'austrália', 'au', 'sydney', 'bondi'], spot: { name: 'Sydney (Bondi Beach & Porto)', admin1: 'New South Wales', country_code: 'AU', latitude: -33.8688, longitude: 151.2093 } },
  { keys: ['australia', 'austrália', 'au', 'gold coast', 'surfers paradise'], spot: { name: 'Gold Coast (Surfers Paradise)', admin1: 'Queensland', country_code: 'AU', latitude: -28.0003, longitude: 153.4309 } },
  { keys: ['australia', 'austrália', 'au', 'melbourne'], spot: { name: 'Melbourne (Port Phillip Bay)', admin1: 'Victoria', country_code: 'AU', latitude: -37.8140, longitude: 144.9633 } },
  { keys: ['australia', 'austrália', 'au', 'brisbane', 'moreton'], spot: { name: 'Brisbane (Moreton Bay)', admin1: 'Queensland', country_code: 'AU', latitude: -27.4679, longitude: 153.2500 } },
  { keys: ['australia', 'austrália', 'au', 'perth', 'cottesloe'], spot: { name: 'Perth (Cottesloe Beach)', admin1: 'Western Australia', country_code: 'AU', latitude: -31.9522, longitude: 115.8614 } },
  { keys: ['australia', 'austrália', 'au', 'cairns', 'barrier reef'], spot: { name: 'Cairns (Grande Barreira)', admin1: 'Queensland', country_code: 'AU', latitude: -16.9186, longitude: 145.7781 } },
  // Portugal
  { keys: ['portugal', 'pt', 'lisboa', 'cascais', 'estoril'], spot: { name: 'Lisboa / Cascais', admin1: 'Lisboa', country_code: 'PT', latitude: 38.6979, longitude: -9.4215 } },
  { keys: ['portugal', 'pt', 'porto', 'matosinhos'], spot: { name: 'Porto / Matosinhos', admin1: 'Porto', country_code: 'PT', latitude: 41.1822, longitude: -8.6939 } },
  { keys: ['portugal', 'pt', 'algarve', 'faro', 'lagos'], spot: { name: 'Algarve (Faro / Lagos)', admin1: 'Algarve', country_code: 'PT', latitude: 37.0194, longitude: -7.9304 } },
  { keys: ['portugal', 'pt', 'peniche', 'supertubos', 'nazare', 'nazaré'], spot: { name: 'Peniche / Nazaré', admin1: 'Leiria', country_code: 'PT', latitude: 39.3558, longitude: -9.3811 } },
  // EUA
  { keys: ['eua', 'usa', 'miami', 'florida', 'flórida'], spot: { name: 'Miami Beach', admin1: 'Florida', country_code: 'US', latitude: 25.7907, longitude: -80.1300 } },
  { keys: ['eua', 'usa', 'san diego', 'california', 'califórnia'], spot: { name: 'San Diego (Pacific Beach)', admin1: 'California', country_code: 'US', latitude: 32.7157, longitude: -117.1611 } },
  // Uruguai / Argentina
  { keys: ['uruguai', 'uruguay', 'punta del este'], spot: { name: 'Punta del Este', admin1: 'Maldonado', country_code: 'UY', latitude: -34.9667, longitude: -54.9500 } },
  { keys: ['argentina', 'mar del plata'], spot: { name: 'Mar del Plata', admin1: 'Buenos Aires', country_code: 'AR', latitude: -38.0055, longitude: -57.5426 } }
];

export async function searchCoastalLocations(term = '') {
  const clean = String(term || '').trim();
  if (!clean) return PRESET_SPOTS.slice(0, 6);
  const norm = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  const results = [];
  const seen = new Set();
  const addSpot = spot => {
    if (!spot) return;
    const key = `${spot.name}::${spot.admin1 || ''}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      results.push(spot);
    }
  };

  // 1. Matches em COASTAL_ALIASES
  for (const item of COASTAL_ALIASES) {
    if (item.keys.some(k => norm === k || (norm.length >= 2 && k.includes(norm)) || (k.length >= 3 && norm.includes(k)))) {
      addSpot(item.spot);
    }
  }

  // 2. Matches em PRESET_SPOTS
  for (const preset of PRESET_SPOTS) {
    const pNorm = preset.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const pAdminNorm = (preset.admin1 || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (pNorm.includes(norm) || pAdminNorm.includes(norm) || norm.includes(pNorm)) {
      addSpot(preset);
    }
  }

  // 3. Matches em SEO_COASTAL_LOCATIONS
  for (const seo of SEO_COASTAL_LOCATIONS) {
    const sNorm = seo.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const sAdminNorm = (seo.admin1 || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (sNorm.includes(norm) || sAdminNorm.includes(norm) || norm.includes(sNorm)) {
      addSpot(seo);
    }
  }

  // 4. Se tiver pelo menos 3 caracteres e estiver online, consulta OpenStreetMap (praias e orlas) com fallback para Open-Meteo
  if (clean.length >= 3 && typeof fetch !== 'undefined') {
    try {
      const variants = [clean];
      if (/^praia\s+de\s+/i.test(clean)) {
        const rest = clean.replace(/^praia\s+de\s+/i, '').trim();
        variants.push(`Praia do ${rest}`);
        variants.push(rest);
      } else if (/^praia\s+do\s+/i.test(clean)) {
        const rest = clean.replace(/^praia\s+do\s+/i, '').trim();
        variants.push(`Praia de ${rest}`);
        variants.push(rest);
      } else if (/^praia\s+/i.test(clean)) {
        variants.push(clean.replace(/^praia\s+/i, '').trim());
      }

      for (const v of [...new Set(variants.filter(Boolean))]) {
        const osmUrl = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(v)}&format=json&countrycodes=br&limit=6&addressdetails=1`;
        const res = await fetch(osmUrl, { headers: { 'Accept-Language': 'pt-BR,pt;q=0.9' } });
        if (res.ok) {
          const data = await res.json();
          const valid = (Array.isArray(data) ? data : []).filter(i => i.class !== 'highway' && i.class !== 'amenity' && i.class !== 'shop');
          for (const item of valid) {
            const addr = item.address || {};
            const name = addr.beach || item.name || (item.display_name ? item.display_name.split(',')[0].trim() : 'Praia');
            const city = addr.city || addr.town || addr.municipality || addr.village || addr.suburb || '';
            const state = addr.state || '';
            addSpot({
              name,
              admin1: [city, state].filter(Boolean).join(', ') || 'Brasil',
              country_code: 'BR',
              latitude: parseFloat(item.lat),
              longitude: parseFloat(item.lon)
            });
          }
          if (valid.some(i => i.type === 'beach')) break;
        }
      }
    } catch {}

    if (results.length < 4) {
      try {
        const resp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=pt&format=json`);
        if (resp.ok) {
          const data = await resp.json();
          const rawResults = data.results || [];
          for (const r of rawResults) {
            addSpot({
              name: r.name,
              admin1: [r.admin1, r.country_code === 'BR' ? (r.admin1 ? '' : 'Brasil') : r.country].filter(Boolean).join(', ') || 'Brasil',
              country_code: r.country_code || 'BR',
              latitude: r.latitude,
              longitude: r.longitude
            });
          }
        }
      } catch {}
    }
  }

  return results.slice(0, 8);
}

const seoHaversineKm = (lat1, lon1, lat2, lon2) => {
  const rad = deg => (deg * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export function findNearbySeoLocations(location = {}, count = 6) {
  const lat = Number.isFinite(Number(location?.latitude)) ? Number(location.latitude) : -7.115;
  const lon = Number.isFinite(Number(location?.longitude)) ? Number(location.longitude) : -34.8631;
  const currentSlug = location?.slug || slugifyLocation(location?.name || '', location?.admin1 || '');

  return SEO_COASTAL_LOCATIONS
    .filter(item => item.slug !== currentSlug)
    .map(item => ({
      ...item,
      distanceKm: Math.max(1, Math.round(seoHaversineKm(lat, lon, item.latitude, item.longitude)))
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, count);
}

export function getOfficialHarborForSeo(location = {}) {
  const lat = Number.isFinite(Number(location?.latitude)) ? Number(location.latitude) : -7.115;
  const lon = Number.isFinite(Number(location?.longitude)) ? Number(location.longitude) : -34.8631;
  if (Math.abs(lat - -7.0319) < 0.55 && Math.abs(lon - -34.8375) < 0.55) {
    return {
      id: 'pb01',
      name: 'Porto de Cabedelo (Tábua Oficial DHN / Marinha do Brasil)',
      state: 'PB',
      distanceKm: Math.max(1, Math.round(seoHaversineKm(lat, lon, -6.9717, -34.8386)))
    };
  }
  const nearest = findNearestBrazilianHarbor({ latitude: lat, longitude: lon }, 850);
  if (nearest) {
    return {
      id: nearest.id,
      name: nearest.name,
      state: nearest.state,
      distanceKm: nearest.distanceKm || Math.max(1, Math.round(seoHaversineKm(lat, lon, nearest.lat, nearest.lng)))
    };
  }
  return {
    id: 'dhn-br',
    name: 'Estação Maregráfica Costeira DHN / CHM (Marinha do Brasil)',
    state: 'BR',
    distanceKm: 12
  };
}

export function getRegionalSpeciesForSeo(location = {}) {
  const lat = Number.isFinite(Number(location?.latitude)) ? Number(location.latitude) : -7.115;
  const lon = Number.isFinite(Number(location?.longitude)) ? Number(location.longitude) : -34.8631;
  const regionKey = coastalRegionFor({ latitude: lat, longitude: lon, country_code: location?.country_code || 'BR' }) || 'nordeste';
  return SPECIES_CATALOG.filter(sp => sp.regions.includes(regionKey)).slice(0, 8);
}

export function buildAdaptiveSeoMetadata({
  location = {},
  events = [],
  dateString = '',
  moonName = '',
  baseUrl = 'https://horadamare.com.br/',
  useCleanPath = false
} = {}) {
  const cityName = String(location?.name || 'João Pessoa').replace(/\s*\(.*?\)\s*/g, '').trim() || 'João Pessoa';
  const region = String(location?.admin1 || 'Paraíba, PB').trim();
  const lat = Number.isFinite(Number(location?.latitude)) ? Number(location.latitude) : -7.115;
  const lon = Number.isFinite(Number(location?.longitude)) ? Number(location.longitude) : -34.8631;
  const slug = location?.slug || slugifyLocation(cityName, region);
  const catalogEntry = SEO_COASTAL_LOCATIONS.find(item => item.slug === slug) || null;
  const ufMatch = region.match(/\b([A-Z]{2})\b/);
  const uf = location?.uf || catalogEntry?.uf || (ufMatch ? ufMatch[1] : 'PB');
  const macroRegion = location?.macroRegion || catalogEntry?.macroRegion || 'Nordeste';
  const localBeaches = location?.beaches || catalogEntry?.beaches || `Principais praias e valões de ${cityName}`;

  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const queryCanonicalUrl = `${cleanBase}?local=${encodeURIComponent(slug)}`;
  const cleanCanonicalUrl = `${cleanBase}tabua-da-mare/${encodeURIComponent(slug)}/`;
  const canonicalUrl = useCleanPath ? cleanCanonicalUrl : queryCanonicalUrl;
  const ogImage = `${cleanBase}assets/chumbada-oficial-banner.png`;

  const getEventLevel = e => (Number.isFinite(e?.level) ? Number(e.level) : Number.isFinite(e?.height) ? Number(e.height) : null);
  const getEventHour = e => e?.hour || String(e?.time || '').slice(11, 16) || '—';

  const highs = (events || []).filter(e => e.type === 'high');
  const lows = (events || []).filter(e => e.type === 'low');

  const fmtEvent = e => {
    const h = getEventHour(e);
    const val = getEventLevel(e);
    const lvl = val !== null ? ` (${val.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}m)` : '';
    return `${h}${lvl}`;
  };

  const allLevels = (events || []).map(getEventLevel).filter(v => v !== null);
  const maxLevel = allLevels.length ? Math.max(...allLevels) : null;
  const minLevel = allLevels.length ? Math.min(...allLevels) : null;
  const amplitudeM = maxLevel !== null && minLevel !== null ? Math.max(0.1, Number((maxLevel - minLevel).toFixed(2))) : null;
  const tideRegime = amplitudeM === null
    ? 'Maré Costeira Semidiurna'
    : amplitudeM >= 1.8
      ? 'Maré Viva (Sizígia · Grande Amplitude)'
      : amplitudeM <= 1.0
        ? 'Maré Morta (Quadratura · Correnteza Suave)'
        : 'Maré Moderada (Amplitude Intermediária)';

  const highSummary = highs.length ? `Maré alta às ${highs.map(fmtEvent).join(' e ')}` : 'Horários de maré alta (preamar)';
  const lowSummary = lows.length ? `maré baixa às ${lows.map(fmtEvent).join(' e ')}` : 'maré baixa (baixa-mar)';
  const moonText = moonName ? `, fase da lua ${moonName}` : '';

  const nearestHarbor = getOfficialHarborForSeo({ ...location, latitude: lat, longitude: lon });
  const regionalSpecies = getRegionalSpeciesForSeo({ ...location, latitude: lat, longitude: lon });
  const nearbyLocations = findNearbySeoLocations({ ...location, slug, latitude: lat, longitude: lon }, 6);
  const topSpeciesNames = regionalSpecies.slice(0, 5).map(s => s.name.split('/')[0].trim()).join(', ');

  const title = `Tábua da Maré em ${cityName} Hoje e Amanhã (${region}) | Hora da Maré`;
  const description = `Tábua da maré em ${cityName} (${region}) para hoje e amanhã: ${highSummary}, ${lowSummary}${moonText}, previsão de ondas, vento e melhores horários de pesca costeira no Hora da Maré.`;

  const cityLower = cityName.toLowerCase();
  const cityAscii = cityLower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const keywords = [
    `tábua da maré ${cityLower}`,
    `tabua de mare ${cityAscii}`,
    `tábua da maré em ${cityLower}`,
    `tábua da maré ${cityLower} hoje`,
    `tábua da maré ${cityLower} amanhã`,
    `tábua da maré para hoje`,
    `tábua da maré para amanhã`,
    `tabua da mare ${cityAscii} 2026`,
    `maré alta ${cityLower}`,
    `maré baixa ${cityLower}`,
    `pesca de praia ${cityLower}`,
    `tabela solunar ${cityLower}`
  ].join(', ');

  const heading = `Tábua da Maré em ${cityName} (${region}) — Hoje e Amanhã`;
  const formattedDate = dateString ? dateString.split('-').reverse().join('/') : 'hoje';
  const summaryParagraph = events && events.length
    ? `Consulte a tábua da maré atualizada para ${cityName} (${region}). Para ${formattedDate}, temos ${highSummary} e ${lowSummary}${moonText}${amplitudeM !== null ? `, com amplitude de ${amplitudeM.toLocaleString('pt-BR')} m (${tideRegime})` : ''}. Referência maregráfica oficial: ${nearestHarbor.name}. As melhores janelas de pesca costeira e surfcasting iniciam após o reponto da maré baixa até o ápice da preamar.`
    : `Consulte gratuitamente a tábua da maré em ${cityName} (${region}) para hoje, amanhã e próximos 7 dias, com horários oficiais de preamar e baixa-mar (${nearestHarbor.name}), atividade solunar, altura de ondas e vento na costa.`;

  const dailyBulletinText = events && events.length
    ? `Hoje (${formattedDate}) em ${cityName} (${uf}), o ciclo marítimo apresenta ${highs.length} preamar(es) e ${lows.length} baixa-mar(es): ${highSummary} e ${lowSummary}. A variação máxima prevista é de ${amplitudeM !== null ? `${amplitudeM.toLocaleString('pt-BR')} metros` : 'amplitude padrão costeira'}, caracterizando ${tideRegime}${moonName ? ` sob influência da ${moonName}` : ''}. Nas praias de ${localBeaches}, o momento de ouro para a pesca de arremesso ocorre durante a enchente, quando a água oxigenada invade os canais e valões.`
    : `O boletim maregráfico de hoje para ${cityName} (${uf}) monitora continuamente as variações de preamar e baixa-mar baseadas na estação ${nearestHarbor.name}, ideais para pesca nas praias de ${localBeaches}.`;

  const tomorrowSummaryText = `Planejando pescar ou ir à praia amanhã ou no fim de semana em ${cityName}? No ciclo lunar semidiurno do litoral de ${uf}, os picos de maré alta e maré baixa avançam cerca de 45 a 55 minutos por dia. Selecione a aba "Amanhã" ou os dias do fim de semana no calendário acima para visualizar a curva horária completa, o índice de sargaço e a previsão de vento e swell para ${cityName}.`;

  const semanticTideTableRows = (events || []).map((e, idx) => {
    const isHigh = e.type === 'high';
    const hour = getEventHour(e);
    const val = getEventLevel(e);
    const levelFormatted = val !== null ? `${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m` : '—';
    const orderNum = Math.floor(idx / 2) + 1;
    const label = isHigh ? `${orderNum}ª Maré Alta (Preamar)` : `${orderNum}ª Maré Baixa (Baixa-Mar)`;
    const fishingTip = isHigh
      ? 'Ápice da enchente · Peixes ativos no 1º e 2º valão e canais próximos à arrebentação'
      : 'Estofo de baixa · Ideal para leitura de valões, bancos de areia e coleta de iscas';
    return { type: e.type, label, hour, levelFormatted, fishingTip };
  });

  const faqItems = [
    {
      question: `Qual a tábua da maré em ${cityName} para hoje e amanhã?`,
      answer: summaryParagraph
    },
    {
      question: `Que horas é a maré alta (preamar) e a maré baixa hoje em ${cityName}?`,
      answer: events && events.length
        ? `Hoje em ${cityName} (${region}), os extremos previstos são: ${highSummary} e ${lowSummary}${amplitudeM !== null ? ` (amplitude de ${amplitudeM.toLocaleString('pt-BR')} m — ${tideRegime})` : ''}.`
        : `Os horários de maré alta (preamar) e maré baixa (baixa-mar) em ${cityName} seguem o ciclo semidiurno monitorado pela estação ${nearestHarbor.name}, com duas preamares e duas baixa-mares a cada 24 horas.`
    },
    {
      question: `Qual o melhor horário para pescar na praia em ${cityName}?`,
      answer: `Em ${cityName} (${localBeaches}), as janelas mais produtivas para pesca costeira e surfcasting iniciam cerca de 30 minutos após o estofo da maré baixa e seguem durante toda a maré enchente até a preamar, especialmente quando sincronizadas com os picos solunares maiores.`
    },
    {
      question: `Qual o porto de referência da Marinha do Brasil para a maré de ${cityName}?`,
      answer: `A previsão maregráfica de ${cityName} utiliza como referência oficial a estação ${nearestHarbor.name} (${nearestHarbor.state}), combinada com modelagem astronômica costeira e telemetria oceânica Open-Meteo.`
    },
    {
      question: `Quais os peixes mais comuns na pesca de praia em ${cityName} (${uf})?`,
      answer: `Nas praias e canais de ${cityName} (região ${macroRegion}), as espécies mais frequentes na pesca de arremesso são: ${topSpeciesNames || 'Robalo, Pampo, Corvina, Betara e Xaréu'}.`
    }
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: `Hora da Maré — Tábua da Maré em ${cityName}`,
        url: canonicalUrl,
        applicationCategory: 'WeatherApplication',
        operatingSystem: 'All',
        inLanguage: 'pt-BR',
        description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'BRL'
        },
        contentLocation: {
          '@type': 'Place',
          name: `${cityName}, ${region}`,
          address: {
            '@type': 'PostalAddress',
            addressLocality: cityName,
            addressRegion: uf,
            addressCountry: 'BR'
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: lat,
            longitude: lon
          }
        }
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Hora da Maré — Tábua de Marés do Brasil',
            item: cleanBase
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: `Tábua da Maré ${uf} (${macroRegion})`,
            item: `${cleanBase}#silo-${uf.toLowerCase()}`
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: `Tábua da Maré em ${cityName}`,
            item: canonicalUrl
          }
        ]
      },
      {
        '@type': 'Dataset',
        name: `Tábua da Maré e Tabela Solunar de ${cityName} (${region})`,
        description: `Série temporal diária de preamar, baixa-mar, altura de ondas, vento e períodos solunares para pesca costeira em ${cityName}, ${region}.`,
        url: canonicalUrl,
        inLanguage: 'pt-BR',
        license: 'https://creativecommons.org/licenses/by/4.0/',
        creator: {
          '@type': 'Organization',
          name: 'Hora da Maré (Dados DHN/CHM Marinha do Brasil & Open-Meteo)',
          url: cleanBase
        },
        spatialCoverage: {
          '@type': 'Place',
          name: `${cityName}, ${region}, Brasil`,
          geo: {
            '@type': 'GeoCoordinates',
            latitude: lat,
            longitude: lon
          }
        }
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqItems.map(f => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.answer
          }
        }))
      }
    ]
  };

  return {
    slug,
    cityName,
    region,
    uf,
    macroRegion,
    localBeaches,
    canonicalUrl,
    cleanCanonicalUrl,
    queryCanonicalUrl,
    title,
    description,
    keywords,
    ogTitle: `Tábua da Maré em ${cityName} Hoje e Amanhã (${region}) | Hora da Maré`,
    ogDescription: description,
    ogUrl: canonicalUrl,
    ogImage,
    ogImageAlt: `Curva e horários da Tábua da Maré em ${cityName} (${region}) — Hora da Maré`,
    twitterTitle: `Tábua da Maré em ${cityName} Hoje e Amanhã | Hora da Maré`,
    twitterDescription: description,
    twitterImage: ogImage,
    geoRegion: `BR-${uf}`,
    geoPlacename: `${cityName}, ${region}, Brasil`,
    geoPosition: `${lat};${lon}`,
    geoIcbm: `${lat}, ${lon}`,
    heading,
    summaryParagraph,
    dailyBulletinText,
    tomorrowSummaryText,
    amplitudeM,
    tideRegime,
    nearestHarbor,
    regionalSpecies,
    nearbyLocations,
    semanticTideTableRows,
    faqItems,
    jsonLd
  };
}

const escapeSeoHtml = str =>
  String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function renderSeoCityDynamicBlocksHtml(seo) {
  if (!seo) return '';
  const {
    cityName,
    region,
    uf,
    macroRegion,
    localBeaches,
    amplitudeM,
    tideRegime,
    nearestHarbor,
    regionalSpecies = [],
    nearbyLocations = [],
    semanticTideTableRows = [],
    dailyBulletinText,
    tomorrowSummaryText,
    faqItems = []
  } = seo;

  const tableRowsHtml = semanticTideTableRows.length
    ? semanticTideTableRows
        .map(
          row => `
              <tr class="seo-tide-row is-${escapeSeoHtml(row.type)}">
                <td><span class="seo-tide-badge is-${escapeSeoHtml(row.type)}">${row.type === 'high' ? '▲' : '▼'} ${escapeSeoHtml(row.label)}</span></td>
                <td><strong>${escapeSeoHtml(row.hour)}</strong></td>
                <td><strong>${escapeSeoHtml(row.levelFormatted)}</strong></td>
                <td>${escapeSeoHtml(row.fishingTip)}</td>
              </tr>`
        )
        .join('')
    : `
              <tr>
                <td colspan="4">Selecione uma data acima ou consulte o gráfico horário da maré em ${escapeSeoHtml(cityName)}.</td>
              </tr>`;

  const speciesPillsHtml = regionalSpecies
    .map(
      sp => `
            <span class="seo-species-chip" title="${escapeSeoHtml(sp.bestTide)} · Iscas: ${escapeSeoHtml((sp.baits || []).join(', '))}">
              🐟 <strong>${escapeSeoHtml(sp.name.split('/')[0].trim())}</strong>
              <small>${escapeSeoHtml(sp.zoneLabel || 'Costa')}</small>
            </span>`
    )
    .join('');

  const nearbyLinksHtml = nearbyLocations
    .map(
      loc => `
            <a href="?local=${encodeURIComponent(loc.slug)}" class="seo-spot-link seo-nearby-link" data-seo-spot-slug="${escapeSeoHtml(loc.slug)}">
              <strong>Tábua da Maré ${escapeSeoHtml(loc.name)}</strong>
              <small>${escapeSeoHtml(loc.admin1)} · a ${loc.distanceKm} km</small>
            </a>`
    )
    .join('');

  const faqCardsHtml = faqItems
    .map(
      item => `
          <article class="seo-faq-card">
            <h4>${escapeSeoHtml(item.question)}</h4>
            <p>${escapeSeoHtml(item.answer)}</p>
          </article>`
    )
    .join('');

  return `
        <nav id="seoBreadcrumbsNav" class="seo-breadcrumbs" aria-label="Trilha de navegação costeira">
          <a href="./">Hora da Maré</a>
          <span aria-hidden="true">›</span>
          <a href="#silo-${escapeSeoHtml(String(uf || 'PB').toLowerCase())}">Tábua da Maré ${escapeSeoHtml(uf)} (${escapeSeoHtml(macroRegion)})</a>
          <span aria-hidden="true">›</span>
          <strong aria-current="page">Tábua da Maré em ${escapeSeoHtml(cityName)}</strong>
        </nav>

        <div id="seoSemanticTideTableWrap" class="seo-tide-table-wrap">
          <div class="seo-table-header-row">
            <h3>Tabela Oficial de Extremos da Maré em ${escapeSeoHtml(cityName)} (${escapeSeoHtml(uf)})</h3>
            <span class="seo-regime-pill">${escapeSeoHtml(tideRegime)}${amplitudeM !== null ? ` · Amplitude ${amplitudeM.toLocaleString('pt-BR')} m` : ''}</span>
          </div>
          <div class="seo-table-scroll">
            <table class="seo-tide-table">
              <caption>Tábua da Maré em ${escapeSeoHtml(cityName)} (${escapeSeoHtml(region)}) — Horários de Preamar e Baixa-Mar</caption>
              <thead>
                <tr>
                  <th scope="col">Estado da Maré</th>
                  <th scope="col">Horário</th>
                  <th scope="col">Altura (m)</th>
                  <th scope="col">Comportamento &amp; Pesca Costeira</th>
                </tr>
              </thead>
              <tbody>${tableRowsHtml}
              </tbody>
            </table>
          </div>
        </div>

        <div id="seoTemporalClustersWrap" class="seo-temporal-clusters">
          <article class="seo-bulletin-card">
            <h2>Tábua da Maré em ${escapeSeoHtml(cityName)} Hoje</h2>
            <p>${escapeSeoHtml(dailyBulletinText)}</p>
          </article>
          <article class="seo-bulletin-card">
            <h2>Tábua da Maré em ${escapeSeoHtml(cityName)} Amanhã e Fim de Semana</h2>
            <p>${escapeSeoHtml(tomorrowSummaryText)}</p>
          </article>
        </div>

        <div id="seoLocalEnrichmentWrap" class="seo-enrichment-grid">
          <article class="seo-enrichment-card">
            <span class="seo-enrichment-kicker">⚓ ESTAÇÃO MAREGRÁFICA OFICIAL</span>
            <h3>Porto de Referência da Marinha para ${escapeSeoHtml(cityName)}</h3>
            <p><strong>${escapeSeoHtml(nearestHarbor?.name || 'DHN / Marinha do Brasil')}</strong> (${escapeSeoHtml(nearestHarbor?.state || uf)}) — Distância aproximada: <strong>${nearestHarbor?.distanceKm ?? 5} km</strong>. Dados processados conforme padrões hidrográficos da DHN/CHM e telemetria oceânica Open-Meteo.</p>
          </article>
          <article class="seo-enrichment-card">
            <span class="seo-enrichment-kicker">🏖️ PRAIAS &amp; PESQUEIROS LOCAIS</span>
            <h3>Principais Praias de ${escapeSeoHtml(cityName)} (${escapeSeoHtml(uf)})</h3>
            <p>A curva da maré e as janelas de pesca de 4 horas cobrem toda a orla de <strong>${escapeSeoHtml(localBeaches)}</strong>, ajustando chumbadas e linhas para a arrebentação local.</p>
          </article>
          <article class="seo-enrichment-card seo-enrichment-wide">
            <span class="seo-enrichment-kicker">🎣 BIOLOGIA COSTEIRA · ${escapeSeoHtml(macroRegion.toUpperCase())}</span>
            <h3>Peixes Mais Fisgados na Maré de ${escapeSeoHtml(cityName)}</h3>
            <div class="seo-species-chips-row">${speciesPillsHtml}
            </div>
          </article>
        </div>

        <div id="seoNearbyLocationsWrap" class="seo-nearby-block">
          <h3 class="seo-spots-subtitle">Tábua da Maré nas Praias e Portos Próximos a ${escapeSeoHtml(cityName)}</h3>
          <nav class="seo-spots-grid seo-nearby-grid" aria-label="Praias e portos próximos a ${escapeSeoHtml(cityName)}">${nearbyLinksHtml}
          </nav>
        </div>

        <div id="seoBacklinkToolsWrap" class="seo-backlink-tools-bar">
          <div class="seo-tools-copy">
            <strong>Ferramentas Gratuitas para Pescadores, Pousadas e Marinas de ${escapeSeoHtml(cityName)}</strong>
            <small>Imprima a folha da tábua da maré para sua loja/barco ou incorpore o widget ao vivo no site da sua pousada.</small>
          </div>
          <div class="seo-tools-actions">
            <button type="button" id="btnPrintCityTideSheet" class="seo-tool-btn" data-city-name="${escapeSeoHtml(cityName)}" data-city-slug="${escapeSeoHtml(seo.slug)}">🖨️ Imprimir / Salvar PDF da Maré</button>
            <button type="button" id="btnCopyCityWidgetCode" class="seo-tool-btn is-accent" data-city-name="${escapeSeoHtml(cityName)}" data-city-slug="${escapeSeoHtml(seo.slug)}">🔗 Copiar Widget Maré Ao Vivo (Embed)</button>
          </div>
        </div>

        <div id="seoFaqGridWrap" class="seo-faq-grid">${faqCardsHtml}
        </div>`;
}

export function renderSeoNationalSiloDirectoryHtml(activeSlug = 'joao-pessoa') {
  const macroOrder = ['Nordeste', 'Sudeste', 'Sul', 'Norte'];
  const byMacro = new Map(macroOrder.map(m => [m, []]));
  for (const loc of SEO_COASTAL_LOCATIONS) {
    const m = loc.macroRegion || 'Nordeste';
    if (!byMacro.has(m)) byMacro.set(m, []);
    byMacro.get(m).push(loc);
  }

  return macroOrder
    .map(macro => {
      const list = byMacro.get(macro) || [];
      if (!list.length) return '';
      const statesInMacro = [...new Set(list.map(l => l.uf).filter(Boolean))];
      const linksHtml = list
        .map(loc => {
          const isCurrent = loc.slug === activeSlug;
          return `<a href="?local=${encodeURIComponent(loc.slug)}" data-clean-href="/tabua-da-mare/${encodeURIComponent(loc.slug)}/" class="seo-spot-link${isCurrent ? ' is-active' : ''}" data-seo-spot-slug="${escapeSeoHtml(loc.slug)}"${isCurrent ? ' aria-current="page"' : ''}><strong>${escapeSeoHtml(loc.keyword || `Tábua da Maré ${loc.name}`)}</strong><small>${escapeSeoHtml(loc.admin1)}</small></a>`;
        })
        .join('\n              ');

      const stateAnchors = statesInMacro.map(uf => `<span id="silo-${uf.toLowerCase()}" class="seo-uf-tag">${uf}</span>`).join(' ');

      return `
          <div class="seo-region-silo">
            <div class="seo-silo-header">
              <h4 class="seo-silo-title">Litoral ${escapeSeoHtml(macro)} (${list.length} localidades)</h4>
              <div class="seo-silo-ufs">${stateAnchors}</div>
            </div>
            <nav class="seo-spots-grid" aria-label="Tábua da Maré no Litoral ${escapeSeoHtml(macro)}">
              ${linksHtml}
            </nav>
          </div>`;
    })
    .join('\n');
}
