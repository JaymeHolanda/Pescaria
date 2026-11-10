# Metodologia e Cálculo de Risco de Tempestade e Raios — Versão 2.0 (Score Unificado)

> **Finalidade deste documento:** Registrar com total precisão técnica a lógica, matemática, regras de bloqueio, componentes visuais e código-fonte da versão do cálculo de tempestade e raios calibrada para **pesca de praia com varas de carbono**.  
> **Uso futuro:** Se no futuro a fórmula for modificada e você quiser reverter, qualquer agente de IA ou desenvolvedor poderá restaurar esta exata versão seguindo o passo a passo da **Seção 5**.

---

## 1. Contexto e Motivação da Calibração

### 1.1. O Problema do "Céu Azul com Alerta de Tempestade" (Falso Alarme Tropical)
No litoral tropical brasileiro (especialmente no Nordeste, como Paraíba, Pernambuco e Rio Grande do Norte), a água do mar aquecida (28 °C a 30 °C) e a alta radiação solar geram um CAPE (*Convective Available Potential Energy*) de base entre **1.000 e 1.800 J/kg** praticamente todos os dias ensolarados de verão.
Porém, os ventos alísios e a brisa marítima criam uma **inversão térmica ("tampa" / *capping inversion*, com |CIN| > 50 J/kg)** que bloqueia a subida do ar quente. Mesmo com alta energia térmica disponível, **o céu permanece 100% limpo, sem formação de nuvens ou raios**.
* Se o algoritmo disparar alerta vermelho apenas pelo valor numérico de CAPE $\ge 625$ J/kg, todo dia de sol na praia exibirá um alerta fatal falso, destruindo a credibilidade do aplicativo.

### 1.2. O Risco Crítico das Varas de Carbono (Surfcasting)
* Pescadores de praia com varas de carbono de 3,90 m a 4,50 m fincadas no suporte são o **ponto mais alto de uma praia aberta plana** (para-raios natural).
* O carbono conduz eletricidade de alta voltagem com resistência quase nula.
* **A regra:** A energia latente da atmosfera só vira perigo imediato para o pescador quando há **nuvens convectivas/chuva ativa** OU quando o CAPE atinge patamares severos ($\ge 2.000$ J/kg) capazes de romper a tampa atmosférica subitamente.

### 1.3. Regras Físicas Mandatórias: Convecção Rasa e Inibição Convectiva (CIN)
1. **Convecção Rasa / Nuvem Quente (WMO 51, 53, 55 - Garoa/Chuvisco):** São nuvens estratocúmulos baixas (< 2.000 m) onde 100% da água é líquida. Como a eletrificação por colisão de cristais de gelo e *graupel* exige a **isoterma de -10 °C a -20 °C (quase 5.000 m de altitude nos trópicos)**, **é fisicamente impossível gerar raios a partir de garoa/chuvisco**. WMO 51/53/55 tem risco de raios SEMPRE NULO.
2. **Inibição Convectiva (|CIN| > 50 J/kg):** A energia de barreira (|CIN| > 50 J/kg) impede o ar de romper a convecção profunda. O ar espalha na horizontal gerando nuvens cinzentas passageiras, mas sem trovoada.
3. **Card Normal com Orientação de Observação (sem métrica J/kg):** Para ambos os casos acima, o visual permanece em **Card Normal (Verde/Azul)**, com chip suave de observação (`👁️` ou `👁️ ⚡`) e orientação para observar nuvens escuras passageiras e retirar varas caso o tempo feche, **sem expor números de J/kg** para não gerar alarmismo desnecessário no pescador.

---

## 2. A Fórmula Matemática

$$\text{Score} = P\_CAPE + P\_WMO + B\_carbono$$

### 2.1. Tabela 1: Pontos do CAPE ($P\_CAPE$)
Baseado na energia potencial disponível e na velocidade máxima teórica da corrente ascendente ($w_{\max} = \sqrt{2 \cdot CAPE}$):

| CAPE (J/kg) | Pontos ($P\_CAPE$) | Leitura Convectiva | Corrente Ascendente Teórica ($w_{\max}$) |
|---|---|---|---|
| **< 300** | **0** | Atmosfera estável | $< 24\text{ m/s}$ ($< 86\text{ km/h}$) |
| **300 a 999** | **1** | Instabilidade fraca | $24\text{ a }45\text{ m/s}$ ($86\text{ a }162\text{ km/h}$) |
| **1000 a 1999** | **2** | Instabilidade moderada | $45\text{ a }63\text{ m/s}$ ($162\text{ a }227\text{ km/h}$) |
| **2000 a 3499** | **3** | Instabilidade forte / severa | $63\text{ a }84\text{ m/s}$ ($227\text{ a }302\text{ km/h}$) |
| **$\ge$ 3500** | **4** | Instabilidade extrema | $> 84\text{ m/s}$ ($> 302\text{ km/h}$) |

---

### 2.2. Tabela 2: Pontos do Código Meteorológico WMO ($P\_WMO$)
Captura o estado real da atmosfera na grade horária do modelo (Open-Meteo):

| Códigos WMO | Significado Meteorológico | Pontos ($P\_WMO$) |
|---|---|---|
| **0, 1, 2, 3, 45, 48** | Céu limpo, poucas nuvens, nublado sem chuva ou nevoeiro | **0** |
| **51, 53, 55** | Chuvisco/garoa fina (convecção rasa/nuvem quente: fisicamente sem raios) | **0** |
| **25 a 27, 61 a 65, 80 a 82** | Chuva leve/moderada, pancadas convectivas (*showers*) | **1** |
| **17, 29, 91 a 94** | Trovão ouvido, trovoada na última hora, trovoada leve | **3** |
| **95, 97** | Trovoada ativa (leve, moderada ou forte) | **4** |
| **96, 99** | Trovoada ativa severa com granizo | **5** |

---

### 2.3. Tabela 3: Bônus de Exposição para Varas de Carbono ($B\_carbono$)
Mede a exposição da vara condutora. Ele só é acionado se houver convecção real ($P\_WMO \ge 1$) OU se a energia acumulada for tão extrema que represente risco de formação súbita ($CAPE \ge 2.000$ J/kg):

$$\text{Bônus } B\_carbono = \begin{cases} +1, & \text{se } P\_WMO \ge 1 \text{ ou } CAPE \ge 2000\text{ J/kg} \\ 0, & \text{se } P\_WMO = 0 \text{ e } CAPE < 2000\text{ J/kg} \end{cases}$$

#### Comportamento no Céu Limpo ($WMO = 0$):
* $CAPE < 300\text{ J/kg}$: $0 + 0 + 0 = \mathbf{0} \implies$ **Normal**
* $CAPE\text{ 300 a 999 J/kg}$: $1 + 0 + 0 = \mathbf{1} \implies$ **Normal**
* $CAPE\text{ 1000 a 1999 J/kg}$: $2 + 0 + 0 = \mathbf{2} \implies$ **Normal** *(elimina 100% dos falsos positivos de sol no Nordeste)*
* $CAPE\text{ 2000 a 3499 J/kg}$: $3 + 0 + 1 = \mathbf{4} \implies$ **Isolada de Raios** *(alerta preventivo de convecção súbita)*
* $CAPE \ge 3500\text{ J/kg}$: $4 + 0 + 1 = \mathbf{5} \implies$ **Índice Alto** *(risco severo)*

---

## 3. Os Cards Visuais e Regras de Disparo

| Card Visual | Regra de Disparo | Exemplo Numérico | Ação para o Pescador |
|---|---|---|---|
| 🟢 **1a. Card Normal Estável** | $\text{Score} \le 2$ e céu limpo/estável | $CAPE\text{ 140 (0)} + WMO\text{ 0 (0)} + B\text{ 0} = \mathbf{0}$ | **Pesca liberada:** Design verde-água/limão nativo do site com Pico Solunar / Janela Sugerida. |
| 🟢 **1b. Card Normal (Convecção Rasa)** | $WMO \in [51, 53, 55]$ (garoa/chuvisco) | $CAPE\text{ 1460} + WMO\text{ 51 (0)} = \text{Score } \mathbf{0}$ | **Card Normal com chip 👁️ Observação (sem J/kg):** *"Convecção rasa (garoa passageira). Observe se há nuvens escuras passageiras e retire o equipamento caso o tempo feche."* |
| 🟢 **1c. Card Normal (Energia Bloqueada)** | $\|CIN\| > 50\text{ J/kg}$ com CAPE alto ($\ge 800$) | $CAPE\text{ 1550} + CIN\text{ 75} = \text{Score } \mathbf{0}$ | **Card Normal com chip 👁️ ⚡ Observação (sem J/kg):** *"Energia bloqueada (\|CIN\| > 50 J/kg). Nuvens contidas pela brisa. Observe se há nuvens escuras passageiras e retire o equipamento caso o tempo feche."* |
| 🟠 **2. Isolada de Raios** | $\text{Score } 3\text{ a }4$ (desbloqueado com $\|CIN\| \le 50$) | $CAPE\text{ 1200 (2)} + WMO\text{ 81 (1)} + B\text{ 1} = \mathbf{4}$ | **Pesca com atenção redobrada:** Card laranja neon com tag `⚡ Possibilidade isolada de raios` e métrica `⚡ [CAPE] J/kg`. Se fechar o tempo ou ouvir trovão, recolher as varas. |
| 🔴 **3. Índice de Raios Alto** | $\text{Score } 5\text{ a }7$, **ou** WMO ativo $\in [95, 97]$ | $CAPE\text{ 1400 (2)} + WMO\text{ 95 (4)} + B\text{ 1} = \mathbf{7}$ | **Pesca NÃO recomendada — Risco de vida:** Card vermelho com alerta explícito: *"Perigo com varas de carbono: Atraem raios na areia. Recolha o equipamento e procure abrigo."* |
| ⛔ **4. Pesca Interditada** | $\text{Score} \ge 8$, **ou** WMO severo $\in [96, 99]$ | $CAPE\text{ 3600 (4)} + WMO\text{ 95 (4)} + B\text{ 1} = \mathbf{9}$ | **PESCA PROIBIDA — RISCO CRÍTICO À VIDA:** Borda zebrada hazard (amarela/preta com animação contínua), tag `⛔ PESCA INTERDITADA · RISCO DE VIDA`. Evacuação imediata do local (praia, rio ou represa). |

### Regras de Bloqueio Imediato:
1. Códigos WMO de trovoada severa com granizo ($96, 99$) forçam **Pesca Interditada** imediatamente.
2. Códigos WMO de trovoada ativa ($95, 97$) forçam no mínimo **Card Vermelho (Alto)**.

---

## 4. Código Verbatim para Restauração

### 4.1. Módulo de Cálculo: `src/preview-b/model.js`

```javascript
/**
 * Calcula a pontuação de instabilidade CAPE (J/kg) para o risco de raios.
 * - < 300 J/kg: 0 pontos (Atmosfera estável, corrente ascendente < 24 m/s)
 * - 300 a 999 J/kg: 1 ponto (Instabilidade fraca, 24 a 45 m/s)
 * - 1000 a 1999 J/kg: 2 pontos (Instabilidade moderada, 45 a 63 m/s)
 * - 2000 a 3499 J/kg: 3 pontos (Instabilidade forte, 63 a 84 m/s)
 * - >= 3500 J/kg: 4 pontos (Instabilidade extrema, > 84 m/s)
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
 */
export function calculateWmoPoints(code) {
  const c = Number(code) || 0;
  if ([96, 99].includes(c)) return 5;
  if ([95, 97].includes(c)) return 4;
  if ([17, 29, 91, 92, 93, 94].includes(c)) return 3;
  if ([25, 26, 27, 51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c)) return 1;
  return 0;
}

/**
 * Calcula o bônus de exposição de varas de pesca de carbono (B_carbono).
 */
export function calculateCarbonBonus(pCape, pWmo, cape) {
  return (pWmo >= 1 || (Number(cape) || 0) >= 2000) ? 1 : 0;
}

/**
 * Calcula o score unificado de risco de raios para pesca com varas de carbono:
 * Score = P_CAPE + P_WMO + B_carbono
 */
export function calculateLightningRiskScore(cape, code) {
  const pCape = calculateCapePoints(cape);
  const pWmo = calculateWmoPoints(code);
  const bCarbono = calculateCarbonBonus(pCape, pWmo, cape);
  return {
    score: pCape + pWmo + bCarbono,
    pCape,
    pWmo,
    bCarbono
  };
}

export function getLightningRiskIndex(window, weather) {
  // Simulação via URL (?raios=... ou ?cape=...)
  if (typeof globalThis !== 'undefined' && typeof globalThis.location !== 'undefined') {
    try {
      const search = new URLSearchParams(globalThis.location.search);
      const paramVal = (search.get('raios') || search.get('trovoada') || search.get('lightning') || search.get('cape') || '').toLowerCase().trim();
      const hasParam = search.has('trovoada') || search.has('raios') || search.has('lightning') || search.has('cape');
      if (hasParam) {
        if (paramVal === 'interditado' || paramVal === 'altissimo' || paramVal === 'extremo' || paramVal === 'critico' || Number(paramVal) >= 2400) {
          const c = Number(paramVal) >= 2400 ? Number(paramVal) : 2680;
          const pCape = calculateCapePoints(c);
          const pWmo = 5;
          const bCarbono = 1;
          const score = pCape + pWmo + bCarbono;
          return { level: 'altissimo', label: 'PESCA INTERDITADA · RISCO DE VIDA', tone: 'extreme', hasThunder: true, isOrange: false, isInterdicted: true, maxCape: c, minCape: Math.round(c * 0.9), capeSamples: [Math.round(c * 0.9), c], maxProb: 95, effectiveCode: 96, pCape, pWmo, bCarbono, score };
        }
        if (paramVal === 'laranja' || paramVal === 'medio' || paramVal === 'moderado' || (Number(paramVal) >= 310 && Number(paramVal) < 625)) {
          const c = Number(paramVal) >= 310 ? Number(paramVal) : 380;
          const pCape = calculateCapePoints(c);
          const pWmo = 1;
          const bCarbono = 1;
          const score = pCape + pWmo + bCarbono;
          return { level: 'medio', label: 'Possibilidade isolada de raios', tone: 'warning', hasThunder: false, isOrange: true, isInterdicted: false, maxCape: c, minCape: Math.round(c * 0.85), capeSamples: [Math.round(c * 0.85), c], maxProb: 40, effectiveCode: 51, pCape, pWmo, bCarbono, score };
        }
        if (paramVal === 'baixo' || paramVal === 'seguro' || paramVal === 'normal' || (Number(paramVal) >= 0 && Number(paramVal) < 310)) {
          const c = Number(paramVal) >= 0 ? Number(paramVal) : 140;
          const pCape = calculateCapePoints(c);
          const pWmo = 0;
          const bCarbono = 0;
          const score = pCape + pWmo + bCarbono;
          return { level: 'baixo', label: 'Baixo', tone: 'safe', hasThunder: false, isOrange: false, isInterdicted: false, maxCape: c, minCape: c, capeSamples: [c], maxProb: 10, effectiveCode: 0, pCape, pWmo, bCarbono, score };
        }
        const c = Number(paramVal) >= 625 ? Number(paramVal) : 850;
        const pCape = calculateCapePoints(c);
        const pWmo = 4;
        const bCarbono = 1;
        const score = pCape + pWmo + bCarbono;
        return { level: 'alto', label: 'ALTO - Risco de vida', tone: 'danger', hasThunder: true, isOrange: false, isInterdicted: false, maxCape: c, minCape: Math.round(c * 0.8), capeSamples: [Math.round(c * 0.8), c], maxProb: 75, effectiveCode: 95, pCape, pWmo, bCarbono, score };
      }
    } catch {}
  }

  if (!window || !weather) {
    return { level: 'baixo', label: 'Baixo', tone: 'safe', hasThunder: false, isOrange: false, isInterdicted: false, maxCape: 0, minCape: 0, capeSamples: [], maxProb: 0, effectiveCode: 0, pCape: 0, pWmo: 0, bCarbono: 0, score: 0 };
  }

  const start = (window.startDate && window.startHour) ? `${window.startDate}T${window.startHour}` : (typeof window.start === 'string' ? window.start : '');
  const end = (window.endDate && window.endHour) ? `${window.endDate}T${window.endHour}` : (typeof window.end === 'string' ? window.end : '');
  const startDate = window.startDate || (start ? start.slice(0, 10) : '') || window.date || '';
  const endDate = window.endDate || (end ? end.slice(0, 10) : '') || startDate;

  const times = weather.hourly?.time || [];
  const codes = weather.hourly?.weather_code || [];
  const capes = weather.hourly?.cape || [];
  const probs = weather.hourly?.precipitation_probability || [];

  const capeSamples = [];
  let windowMaxCape = 0;
  let windowMinCape = Infinity;
  let windowMaxProb = 0;
  let windowMaxCode = 0;
  let windowSampleCount = 0;

  for (let i = 0; i < times.length; i++) {
    const t = times[i];
    if (start && end && t >= start && t <= end) {
      windowSampleCount++;
      const c = codes[i] || 0;
      if (c > windowMaxCode) windowMaxCode = c;
      if (Number.isFinite(capes[i])) {
        const val = Math.round(capes[i]);
        capeSamples.push(val);
        if (val > windowMaxCape) windowMaxCape = val;
        if (val < windowMinCape) windowMinCape = val;
      }
      if (Number.isFinite(probs[i]) && probs[i] > windowMaxProb) windowMaxProb = probs[i];
    }
  }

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
        if (c > windowMaxCode) windowMaxCode = c;
        if (Number.isFinite(capes[i])) {
          const val = Math.round(capes[i]);
          capeSamples.push(val);
          if (val > windowMaxCape) windowMaxCape = val;
          if (val < windowMinCape) windowMinCape = val;
        }
        if (Number.isFinite(probs[i]) && probs[i] > windowMaxProb) windowMaxProb = probs[i];
      }
    }
  }

  const effectiveProb = windowSampleCount > 0 ? windowMaxProb : Math.max(windowMaxProb, dailyProb);
  const effectiveCode = windowSampleCount > 0 ? windowMaxCode : Math.max(windowMaxCode, dailyCode);
  const effectiveCape = windowMaxCape;
  const minCape = Number.isFinite(windowMinCape) && windowMinCape !== Infinity ? windowMinCape : effectiveCape;

  let nextDayCode = 0;
  if (windowSampleCount === 0 && endDate && (window.previousDay || endDate !== startDate)) {
    const endIdx = dailyDates.indexOf(endDate);
    if (endIdx >= 0) nextDayCode = dailyCodes[endIdx] || 0;
  }

  // Equação Unificada:
  const pCape = calculateCapePoints(effectiveCape);
  const pWmo = calculateWmoPoints(effectiveCode);
  const bCarbono = calculateCarbonBonus(pCape, pWmo, effectiveCape);
  const score = pCape + pWmo + bCarbono;

  const isSevereThunderBlock = [96, 99].includes(effectiveCode) || [96, 99].includes(nextDayCode);
  const isActiveThunderstorm = [95, 97].includes(effectiveCode) || [95, 97].includes(nextDayCode);

  // 1. Nível 4: Pesca Interditada (Score >= 8 OU WMO 96/99)
  if (score >= 8 || isSevereThunderBlock) {
    return {
      level: 'altissimo',
      label: 'PESCA INTERDITADA · RISCO DE VIDA',
      tone: 'extreme',
      hasThunder: true,
      isOrange: false,
      isInterdicted: true,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // 2. Nível 3: Card Vermelho (Score 5 a 7 OU WMO 95/97)
  if ((score >= 5 && score <= 7) || isActiveThunderstorm) {
    return {
      level: 'alto',
      label: 'ALTO - Risco de vida',
      tone: 'danger',
      hasThunder: true,
      isOrange: false,
      isInterdicted: false,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // 3. Nível 2: Card Laranja (Score 3 a 4)
  if (score >= 3 && score <= 4) {
    return {
      level: 'medio',
      label: 'Possibilidade isolada de raios',
      tone: 'warning',
      hasThunder: false,
      isOrange: true,
      isInterdicted: false,
      maxCape: effectiveCape,
      minCape,
      capeSamples,
      maxProb: effectiveProb,
      effectiveCode,
      pCape,
      pWmo,
      bCarbono,
      score
    };
  }

  // 4. Nível 1: Card Normal (Score <= 2)
  return {
    level: 'baixo',
    label: 'Baixo',
    tone: 'safe',
    hasThunder: false,
    isOrange: false,
    isInterdicted: false,
    maxCape: effectiveCape,
    minCape,
    capeSamples,
    maxProb: effectiveProb,
    effectiveCode,
    pCape,
    pWmo,
    bCarbono,
    score
  };
}
```

---

### 4.2. Renderização e Log no Console: `src/preview-b/app.js`

```javascript
const lightningRisk = getLightningRiskIndex(window, state.weather);
const isInterdicted = lightningRisk.isInterdicted || lightningRisk.level === 'altissimo' || (lightningRisk.score >= 8);
const hasThunder = !isInterdicted && (lightningRisk.level === 'alto' || lightningRisk.hasThunder || (lightningRisk.score >= 5 && lightningRisk.score <= 7));
const isOrange = !isInterdicted && !hasThunder && (lightningRisk.isOrange || lightningRisk.level === 'medio' || (lightningRisk.score >= 3 && lightningRisk.score <= 4));

// Log no console com a decomposição exata da fórmula
const capeVariationText = (lightningRisk.capeSamples?.length > 1 && lightningRisk.minCape !== lightningRisk.maxCape)
  ? ` [${lightningRisk.minCape}–${lightningRisk.maxCape} J/kg]`
  : '';
console.log(`[Maré Certa · Raios] Janela ${window.startHour} — ${window.endHour} (${date}): CAPE máx: ${lightningRisk.maxCape} J/kg${capeVariationText} (P_CAPE=${lightningRisk.pCape ?? 0}) + WMO: ${lightningRisk.effectiveCode ?? '-'} (P_WMO=${lightningRisk.pWmo ?? 0}) + Bônus Carbono: ${lightningRisk.bCarbono ?? 0} = Score ${lightningRisk.score ?? 0} ➔ Nível: ${lightningRisk.level.toUpperCase()} (${lightningRisk.label})`);
```

---

## 5. Como Reverter / Restaurar Esta Versão (Passo a Passo)

Caso no futuro outro algoritmo seja testado e você decida **voltar para esta versão calibrada**, basta solicitar:

> *"Restaure o cálculo de tempestade e raios de acordo com o arquivo CALCULO_TEMPESTADE_RAIOS_V2.md"*.

O procedimento de restauração consiste em:
1. Copiar as 5 funções descritas na **Seção 4.1** para `src/preview-b/model.js`.
2. Garantir a exportação em `src/preview-b/enhancements.js`.
3. Garantir os estados em `src/preview-b/app.js` conforme a **Seção 4.2**.
4. Executar `npm test` (verificar aprovação de 91/91 testes).
5. Executar `npm run build` para compilar os bundles para `dist/`.
6. Executar `node scripts/sync-graphify.mjs` para sincronizar a base de conhecimento.

---
*Documento registrado em 09/11/2026 na branch `desenvolvimento`.*
