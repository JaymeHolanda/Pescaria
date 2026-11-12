/**
 * Regras de Domínio e Inteligência do Diário Secreto de Capturas — Maré Certa
 * Visão prática de campo: surfcasting, costão rochoso, canais e estuários.
 */

/**
 * Fases da maré com terminologia autêntica de campo e badges visuais.
 */
export const TIDE_PHASES = {
  estofo_baixa: {
    id: 'estofo_baixa',
    label: 'Estofo de Baixa-Mar',
    shortLabel: 'Reponto Baixo',
    icon: '⚓',
    badgeClass: 'badge-slack-low',
    isSlack: true,
    description: 'Água parada no ponto mais seco. Momento que a correnteza zera antes de começar a encher.'
  },
  enchente_inicial: {
    id: 'enchente_inicial',
    label: 'Início de Enchente (Repiquete)',
    shortLabel: 'Início Enchente',
    icon: '🌊',
    badgeClass: 'badge-flood-early',
    isSlack: false,
    description: 'Primeira e segunda hora da maré subindo. Água oxigenada entra lavando os fundões; altíssima atividade de predadores.'
  },
  enchente_plena: {
    id: 'enchente_plena',
    label: 'Enchente Plena',
    shortLabel: 'Enchendo Forte',
    icon: '⬆️',
    badgeClass: 'badge-flood-full',
    isSlack: false,
    description: 'Correnteza forte para dentro. Peixes forrageiros sobem em direção às galhadas, mangues e espraiados rasos.'
  },
  estofo_alta: {
    id: 'estofo_alta',
    label: 'Estofo de Preia-Mar',
    shortLabel: 'Reponto Alto',
    icon: '🌊',
    badgeClass: 'badge-slack-high',
    isSlack: true,
    description: 'Maré cheia no ápice, correnteza estabilizada. Peixes comem tranquilos no topo das lajes e margens altas.'
  },
  vazante_inicial: {
    id: 'vazante_inicial',
    label: 'Início de Vazante',
    shortLabel: 'Início Vazante',
    icon: '📉',
    badgeClass: 'badge-ebb-early',
    isSlack: false,
    description: 'A água vira e começa a puxar para fora. Momento de ouro: camarões e alevinos saem do raso e caem na boca dos predadores nos canais.'
  },
  vazante_plena: {
    id: 'vazante_plena',
    label: 'Vazante Plena',
    shortLabel: 'Vazando Forte',
    icon: '⬇️',
    badgeClass: 'badge-ebb-full',
    isSlack: false,
    description: 'Água correndo forte para o mar. Exige chumbo mais pesado no surfcasting e arremessos nos remansos e poções.'
  }
};

/**
 * Classifica a fase da maré a partir da altura e da taxa de variação.
 * @param {Object} params
 * @param {number} params.currentLevel - Altura da maré em metros (ex: 0.4)
 * @param {boolean} [params.isRising] - Se a maré está subindo
 * @param {number} [params.minutesToSlack] - Minutos até o próximo estofo (baixa ou alta)
 * @param {number} [params.minDayLevel] - Nível mínimo do dia
 * @param {number} [params.maxDayLevel] - Nível máximo do dia
 */
export function classifyTidePhase({
  currentLevel = 0,
  isRising = true,
  minutesToSlack = null,
  minDayLevel = 0.2,
  maxDayLevel = 2.4
}) {
  const amplitude = Math.max(0.1, maxDayLevel - minDayLevel);
  const relativePos = Math.min(1, Math.max(0, (currentLevel - minDayLevel) / amplitude));

  // Se estiver a menos de 40 min de um pico ou vale, é estofo (reponto)
  if (minutesToSlack !== null && minutesToSlack <= 35) {
    return relativePos < 0.5 ? TIDE_PHASES.estofo_baixa : TIDE_PHASES.estofo_alta;
  }

  // Se está muito próximo do fundo (<15% da amplitude)
  if (relativePos <= 0.15) {
    return isRising ? TIDE_PHASES.enchente_inicial : TIDE_PHASES.estofo_baixa;
  }

  // Se está muito próximo do topo (>85% da amplitude)
  if (relativePos >= 0.85) {
    return isRising ? TIDE_PHASES.estofo_alta : TIDE_PHASES.vazante_inicial;
  }

  // Meio do caminho
  if (isRising) {
    return relativePos < 0.45 ? TIDE_PHASES.enchente_inicial : TIDE_PHASES.enchente_plena;
  } else {
    return relativePos > 0.55 ? TIDE_PHASES.vazante_inicial : TIDE_PHASES.vazante_plena;
  }
}

/**
 * Classifica o vento em termos de navegabilidade e pesca costeira.
 */
export function classifyWind({ speedKmh = 0, directionDeg = 0 }) {
  const speed = Number(speedKmh) || 0;
  const deg = Number(directionDeg) || 0;

  // Direção cardeal
  const cardinals = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  const index = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  const cardinal = cardinals[index];

  let intensity = 'calmo';
  let label = 'Vento Calmo';
  let badgeClass = 'badge-wind-calm';
  let impact = 'Mar liso ou espelhado. Perfeito para arremessos longos e água clara.';

  if (speed <= 9) {
    intensity = 'calmo';
    label = 'Vento Brando';
    badgeClass = 'badge-wind-calm';
    impact = 'Condição excelente. Não afeta o arremesso nem suja a água.';
  } else if (speed <= 18) {
    intensity = 'ideal';
    label = 'Vento Moderado (Ideal)';
    badgeClass = 'badge-wind-ideal';
    impact = 'Forma leve marola oxigenada na praia e costão. Ativa os peixes sem arrastar chumbada.';
  } else if (speed <= 28) {
    intensity = 'moderado';
    label = 'Vento Fresco';
    badgeClass = 'badge-wind-moderate';
    impact = 'Exige chumbada com garras ou peso maior (>120g). Atenção à formação de sargassum.';
  } else if (speed <= 40) {
    intensity = 'forte';
    label = 'Vento Forte';
    badgeClass = 'badge-wind-strong';
    impact = 'Mar mexido e água turva. Difícil manter a linha esticada; procure canais abrigados.';
  } else {
    intensity = 'extremo';
    label = 'Ventania / Mar Mexido';
    badgeClass = 'badge-wind-extreme';
    impact = 'Condição perigosa em costão e lajes. Pesca recomendada apenas em mangues ou remansos.';
  }

  return {
    speedKmh: speed,
    directionDeg: deg,
    cardinal,
    intensity,
    label,
    badgeClass,
    impact
  };
}

/**
 * Classifica a lua e o impacto de sizígia/quadratura na pescaria.
 */
export function classifyMoon({ phaseName = '', phasePercent = 50 }) {
  const norm = String(phaseName).toLowerCase();
  const pct = Number(phasePercent);

  const isFull = norm.includes('cheia') || (pct >= 90 && pct <= 100);
  const isNew = norm.includes('nova') || (pct >= 0 && pct <= 10);
  const isSizigia = isFull || isNew;

  const isQuarter = norm.includes('quarto') || norm.includes('minguante') || norm.includes('crescente');

  let tideType = isSizigia ? 'sizigia' : 'quadratura';
  let typeLabel = isSizigia ? 'Maré de Sizígia (Maré Viva)' : 'Maré de Quadratura (Maré Morta)';
  let icon = isFull ? '🌕' : isNew ? '🌑' : '🌓';
  let tip = isSizigia
    ? 'Grande variação de maré (seca muito e enche muito). Correntezas mais fortes, ideal para Pampo na praia e peixes de canal.'
    : 'Pouca variação entre alta e baixa. Correnteza fraca e água mais limpa, ideal para Betara, Robalo na galhada e pesca de fundo.';

  return {
    phaseName: phaseName || (isFull ? 'Cheia' : isNew ? 'Nova' : 'Quarto'),
    phasePercent: pct,
    icon,
    tideType,
    typeLabel,
    isSizigia,
    tip
  };
}

/**
 * Conhecimento de campo e guia tático das espécies mais cobiçadas do litoral brasileiro.
 */
export const TACTICAL_SPECIES_GUIDE = {
  'robalo': {
    name: 'Robalo (Flecha / Peva)',
    scientificName: 'Centropomus spp.',
    bestTides: ['estofo_baixa', 'enchente_inicial', 'vazante_inicial'],
    favoriteWind: 'Vento brando terral ou calmo (< 15 km/h)',
    favoriteTideType: 'Marés com correnteza moderada (evitar enxurrada violenta)',
    topBaits: ['Camarão vivo', 'Jighead com soft shad (8cm a 10cm)', 'Plug de meia-água', 'Lambari / Sardinha viva'],
    proTip: 'O Robalo ataca na troca de maré (estofo) rente às estruturas (galhadas, pilares e pedras). Isca parada é isca esquecida: trabalhe com toques sutis.'
  },
  'pampo': {
    name: 'Pampo (Verdadeiro / Galhudo)',
    scientificName: 'Trachinotus spp.',
    bestTides: ['enchente_inicial', 'enchente_plena'],
    favoriteWind: 'Vento moderado que cavouque o fundo sem arrebentar linha',
    favoriteTideType: 'Sizígia (Maré Viva com grande repuxo)',
    topBaits: ['Corrupto vivo', 'Tatuíra fresca', 'Minhoca de praia', 'Camarão fresco com casca'],
    proTip: 'Pampo come na espuma branca do 1º e 2º canalete. Use chicote de 2 anzóis Maruseigo com flutuador colorido (amarelo ou vermelho) na pernada de cima.'
  },
  'corvina': {
    name: 'Corvina',
    scientificName: 'Micropogonias furnieri',
    bestTides: ['vazante_inicial', 'vazante_plena', 'estofo_baixa'],
    favoriteWind: 'Qualquer vento brando a moderado; excelente à noite ou madrugada',
    favoriteTideType: 'Sizígia ou Quadratura em canais profundos',
    topBaits: ['Camarão descascado', 'Filé de sardinha salgada', 'Lula em tiras', 'Pedaço de corrupto'],
    proTip: 'A corvina fuça a lama do fundo. Mantenha a chumbada apoiada sem arrastar. Toques firmes de ponta de vara indicam que o cardume encostou.'
  },
  'betara': {
    name: 'Betara / Papa-terra',
    scientificName: 'Menticirrhus americanus',
    bestTides: ['enchente_plena', 'estofo_alta', 'enchente_inicial'],
    favoriteWind: 'Vento fraco a brando; mar espelhado ou com marola suave',
    favoriteTideType: 'Quadratura (maré mais mansa, sem puxada forte)',
    topBaits: ['Minhoca de praia (isca rainha)', 'Camarão fresco miúdo', 'Corrupto pequeno'],
    proTip: 'Sensibilidade é tudo. Linha fina (0.20 a 0.23mm), pernada longa de fluorocarbono e anzol pequeno (Akita Kitsune ou Maruseigo 10 a 12).'
  },
  'garoupa': {
    name: 'Garoupa / Badejo',
    scientificName: 'Epinephelus marginatus',
    bestTides: ['estofo_baixa', 'enchente_inicial'],
    favoriteWind: 'Mar com onda oxigenada, mas seguro (sem risco na pedra)',
    favoriteTideType: 'Qualquer maré, priorizando a virada da baixa',
    topBaits: ['Sarda / Sardinha inteira', 'Caranguejo vivo', 'Lula inteira', 'Jig pesado'],
    proTip: 'Pescaria bruta de costão. Trave a fricção da carretilha no talo e use líder 0.70mm+. Se der 1 segundo de folga na fisgada, ela entoca na pedra e você perde a tralha.'
  },
  'xareu': {
    name: 'Xaréu',
    scientificName: 'Caranx hippos',
    bestTides: ['enchente_plena', 'vazante_inicial'],
    favoriteWind: 'Vento com água azul e limpa',
    favoriteTideType: 'Sizígia com grande movimentação de água',
    topBaits: ['Popper na superfície', 'Colher prateada de arremesso', 'Sardinha viva'],
    proTip: 'Ataques na superfície espalhando manjuba. Recolhimento rápido sem parar a manivela. Prepare os braços para a corrida mais violenta do litoral.'
  }
};

/**
 * Identifica o conselho tático para uma espécie pelo nome comum.
 */
export function getTacticalAdvice(speciesName = '') {
  const query = String(speciesName).toLowerCase().trim();
  for (const [key, guide] of Object.entries(TACTICAL_SPECIES_GUIDE)) {
    if (query.includes(key) || guide.name.toLowerCase().includes(query)) {
      return guide;
    }
  }
  return {
    name: speciesName || 'Espécie Costeira',
    scientificName: '',
    bestTides: ['estofo_baixa', 'enchente_inicial'],
    favoriteWind: 'Vento brando (< 18 km/h)',
    favoriteTideType: 'Virada de maré',
    topBaits: ['Camarão fresco/vivo', 'Corrupto', 'Sardinha fresca'],
    proTip: 'Foque nas primeiras duas horas após a virada da maré. Onde a água se move com oxigênio, a comida se move e o peixe ataca.'
  };
}

/**
 * Analisa a coleção de capturas privadas do pescador e extrai o "Padrão Secreto".
 * @param {Array<Object>} catches - Lista de capturas registradas
 * @param {string} [targetSpecies] - Opcional: focar em uma espécie específica
 */
export function analyzeCatchPatterns(catches = [], targetSpecies = null) {
  if (!Array.isArray(catches) || catches.length === 0) {
    return {
      totalCatches: 0,
      hasEnoughData: false,
      headline: 'Ainda sem capturas suficientes',
      narrative: 'Registre seus primeiros peixes para o Maré Certa revelar o padrão secreto dos seus pesqueiros!',
      stats: null
    };
  }

  // Filtrar se o usuário pediu uma espécie específica
  let filtered = catches;
  if (targetSpecies) {
    const q = String(targetSpecies).toLowerCase().trim();
    filtered = catches.filter(c => String(c.species || '').toLowerCase().includes(q));
    if (filtered.length === 0) filtered = catches;
  }

  const total = filtered.length;

  // 1. Contagem por fase de maré
  const tideCounts = {};
  // 2. Contagem por vento
  const windIntensityCounts = {};
  // 3. Contagem por lua
  const moonTypeCounts = { sizigia: 0, quadratura: 0 };
  // 4. Contagem por isca
  const baitCounts = {};
  // 5. Contagem por período do dia
  const periodCounts = { madrugada: 0, manha: 0, tarde: 0, noite: 0 };

  filtered.forEach(c => {
    // Maré
    const tideId = c.tidePhase?.id || c.tidePhase || 'desconhecido';
    tideCounts[tideId] = (tideCounts[tideId] || 0) + 1;

    // Vento
    const windInt = c.wind?.intensity || (c.windKmh <= 15 ? 'calmo' : 'moderado');
    windIntensityCounts[windInt] = (windIntensityCounts[windInt] || 0) + 1;

    // Lua
    if (c.moon?.isSizigia || c.moonType === 'sizigia') {
      moonTypeCounts.sizigia++;
    } else {
      moonTypeCounts.quadratura++;
    }

    // Isca
    if (c.bait) {
      const b = String(c.bait).trim();
      baitCounts[b] = (baitCounts[b] || 0) + 1;
    }

    // Período do dia
    const hour = c.timestamp ? new Date(c.timestamp).getHours() : (c.hour ?? 8);
    if (hour >= 4 && hour < 7) periodCounts.madrugada++;
    else if (hour >= 7 && hour < 13) periodCounts.manha++;
    else if (hour >= 13 && hour < 19) periodCounts.tarde++;
    else periodCounts.noite++;
  });

  // Função auxiliar para achar o mais frequente
  const findDominant = (obj) => {
    let bestKey = null;
    let max = -1;
    for (const [k, v] of Object.entries(obj)) {
      if (v > max && k !== 'desconhecido') {
        max = v;
        bestKey = k;
      }
    }
    return { key: bestKey, count: max, pct: total ? Math.round((max / total) * 100) : 0 };
  };

  const topTide = findDominant(tideCounts);
  const topWind = findDominant(windIntensityCounts);
  const topBait = findDominant(baitCounts);
  const topPeriod = findDominant(periodCounts);

  const dominantTideObj = TIDE_PHASES[topTide.key] || { label: 'Virada de Maré', shortLabel: 'Reponto' };

  // Espécie mais frequente
  const speciesFreq = {};
  filtered.forEach(c => {
    const sp = c.species || 'Peixe';
    speciesFreq[sp] = (speciesFreq[sp] || 0) + 1;
  });
  const topSpecies = findDominant(speciesFreq);

  // Construir a narrativa de impacto
  let headline = `Padrão Detectado (${total} ${total === 1 ? 'captura' : 'capturas'})`;
  let narrative = '';

  if (total < 3) {
    narrative = `Você já registrou ${total} peixe(s). A partir de 3 capturas, o algoritmo começará a cruzar seus dados de maré, vento e lua automaticamente!`;
  } else {
    const tidePhrase = topTide.pct >= 40
      ? `${topTide.pct}% dos seus exemplares bateram em ${dominantTideObj.label.toLowerCase()}`
      : `boa parte das capturas ocorreu na troca de maré`;

    const windPhrase = topWind.pct >= 40
      ? `com vento predominantemente ${topWind.key}`
      : '';

    const baitPhrase = topBait.key && topBait.pct >= 40
      ? `A isca mais fatal no seu histórico foi "${topBait.key}" (${topBait.pct}% de aproveitamento).`
      : '';

    narrative = `🎯 **Seu Segredo Revelado:** ${tidePhrase} ${windPhrase}. ${baitPhrase} Esse é o seu mapa da mina para não bater grade na próxima saída!`;
  }

  return {
    totalCatches: total,
    hasEnoughData: total >= 3,
    topSpeciesName: topSpecies.key || 'Geral',
    headline,
    narrative,
    dominantTide: {
      id: topTide.key,
      label: dominantTideObj.label,
      pct: topTide.pct
    },
    dominantPeriod: {
      period: topPeriod.key,
      pct: topPeriod.pct
    },
    topBait: topBait.key ? { name: topBait.key, pct: topBait.pct } : null,
    moonBreakdown: {
      sizigiaPct: total ? Math.round((moonTypeCounts.sizigia / total) * 100) : 50,
      quadraturaPct: total ? Math.round((moonTypeCounts.quadratura / total) * 100) : 50
    }
  };
}
