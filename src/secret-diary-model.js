/**
 * Maré Certa — Secret Diary Model (Offline-First Engine)
 * Motor offline do Diário Secreto de Capturas com IndexedDB,
 * Carimbo Automático de Telemetria Ambiental (Maré, Vento, Lua, Pressão)
 * e Fila de Sincronização em Background.
 */

import {
  classifyTidePhase,
  classifyWind,
  classifyMoon,
  getTacticalAdvice
} from './secret-diary-rules.js';

export const DB_NAME = 'mare_certa_diary_db';
export const DB_VERSION = 1;
export const STORE_CATCHES = 'secret_catches';
export const STORE_SYNC_QUEUE = 'sync_queue';

/**
 * Cálculo astronômico preciso da fase da lua e iluminação (0% a 100%).
 * Ciclo sinódico médio de 29.53058867 dias.
 */
export function calculateMoonPhase(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  // Ponto de referência: Lua Nova em 2000-01-06T18:14:00Z (timestamp: 947182440000)
  const knownNewMoon = 947182440000;
  const synodicMonthMs = 29.53058867 * 86400000;
  const diff = d.getTime() - knownNewMoon;
  const phaseNormalized = ((diff % synodicMonthMs) + synodicMonthMs) % synodicMonthMs;
  const ageDays = phaseNormalized / 86400000;
  
  // Iluminação aproximada (0.0 a 1.0)
  const illumination = Math.round((1 - Math.cos((2 * Math.PI * ageDays) / 29.53058867)) / 2 * 100);

  let phase = 'Nova';
  let solunarBonus = 'Neutro';

  if (ageDays < 1.84) {
    phase = 'Nova';
    solunarBonus = 'Excelente (Sizígia)';
  } else if (ageDays < 5.53) {
    phase = 'Crescente Inicial';
    solunarBonus = 'Favorável';
  } else if (ageDays < 9.22) {
    phase = 'Quarto Crescente';
    solunarBonus = 'Moderado (Quadratura)';
  } else if (ageDays < 12.91) {
    phase = 'Gibosa Crescente';
    solunarBonus = 'Favorável';
  } else if (ageDays < 16.61) {
    phase = 'Cheia';
    solunarBonus = 'Excelente (Sizígia)';
  } else if (ageDays < 20.30) {
    phase = 'Gibosa Minguante';
    solunarBonus = 'Favorável';
  } else if (ageDays < 23.99) {
    phase = 'Quarto Minguante';
    solunarBonus = 'Moderado (Quadratura)';
  } else if (ageDays < 27.68) {
    phase = 'Minguante Final';
    solunarBonus = 'Favorável';
  } else {
    phase = 'Nova';
    solunarBonus = 'Excelente (Sizígia)';
  }

  return {
    phase,
    ageDays: Number(ageDays.toFixed(1)),
    illumination,
    solunarBonus
  };
}

/**
 * Inferência da tendência da maré a partir da altura ou dados de pontos.
 */
export function inferTideTrend(tideData) {
  if (!tideData) {
    return {
      status: 'estofo',
      statusLabel: 'Estofo / Indeterminado',
      height: 1.2,
      trendLabel: 'Maré intermediária'
    };
  }

  const height = Number.isFinite(tideData.height) ? Number(tideData.height) : (Number.isFinite(tideData.level) ? Number(tideData.level) : 1.2);
  let status = tideData.status;

  if (!status) {
    if (tideData.isRising === true || tideData.direction === 'rising') {
      status = 'enchente';
    } else if (tideData.isFalling === true || tideData.direction === 'falling') {
      status = 'vazante';
    } else if (height <= 0.6) {
      status = 'estofo_baixa';
    } else if (height >= 2.0) {
      status = 'estofo_alta';
    } else {
      status = 'enchente';
    }
  }

  const labels = {
    enchente: 'Enchendo (Maré de Enchente)',
    vazante: 'Vazando (Maré de Vazante)',
    estofo_alta: 'Estofo da Alta (Reponto Superior)',
    estofo_baixa: 'Estofo da Baixa (Reponto Inferior)',
    estofo: 'Estofo da Maré'
  };

  return {
    status,
    statusLabel: labels[status] || 'Estofo da Maré',
    height: Number(height.toFixed(2)),
    coefficient: tideData.coefficient || (height >= 1.8 || height <= 0.4 ? 85 : 55)
  };
}

/**
 * Carimbo Automático de Telemetria Ambiental da Captura.
 * Congela hora exata, maré, lua, vento, pressão e gera o registro auditável.
 */
export function stampCatchTelemetry({
  uid,
  species,
  weight = 0,
  length = 0,
  bait = '',
  technique = 'Praia / Surfcasting',
  spot = {},
  weather = {},
  tide = {},
  photoBlob = null,
  photoUrl = '',
  timestamp = Date.now(),
  userNotes = ''
} = {}) {
  const d = new Date(timestamp);
  const isoTime = d.toISOString();
  const moon = calculateMoonPhase(d);
  const tideInfo = inferTideTrend(tide);

  // Vento e Pressão atmosférica com sanitização
  const windSpeed = Number.isFinite(weather.windSpeed) ? Number(weather.windSpeed) : (Number.isFinite(weather.wind) ? Number(weather.wind) : 12);
  const windDirection = weather.windDirection || (windSpeed <= 10 ? 'Terral Fraco' : 'Sudeste');
  const pressureHpa = Number.isFinite(weather.pressure) ? Number(weather.pressure) : (Number.isFinite(weather.pressureHpa) ? Number(weather.pressureHpa) : 1014);

  const catchId = `secret_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const isRisingParam = tide.isRising ?? (tide.direction === 'rising' ? true : (tide.isFalling ? false : undefined));
  const tidePhaseDetailed = classifyTidePhase({
    currentLevel: tideInfo.height,
    isRising: isRisingParam,
    minDayLevel: tide.minDayLevel ?? 0.3,
    maxDayLevel: tide.maxDayLevel ?? 2.4
  });
  const windDetailed = classifyWind({
    speedKmh: windSpeed,
    directionDeg: weather.directionDeg ?? weather.wind_direction_10m
  });
  const tacticalAdvice = getTacticalAdvice(species);

  return {
    id: catchId,
    uid: uid || 'anon_fisherman',
    isPrivate: true, // 🔒 100% privado - nunca exposto em feed público
    species: String(species || 'Troféu Costeiro').trim(),
    weight: Number(weight) || 0,
    length: Number(length) || 0,
    bait: String(bait || 'Isca viva').trim(),
    technique: String(technique || 'Surfcasting').trim(),
    userNotes: String(userNotes || '').trim(),
    photoUrl: photoUrl || '',
    hasLocalBlob: !!photoBlob,
    createdAt: timestamp,
    dateIso: isoTime.slice(0, 10),
    timeStr: isoTime.slice(11, 16),
    spot: {
      name: spot.name || 'Pesqueiro Pessoal',
      region: spot.region || 'Litoral',
      isSecret: true,
      latitude: spot.latitude ?? null,
      longitude: spot.longitude ?? null
    },
    tacticalAdvice,
    telemetry: {
      tide: {
        height: tideInfo.height,
        status: tideInfo.status,
        statusLabel: tideInfo.statusLabel,
        coefficient: tideInfo.coefficient,
        phaseInfo: tidePhaseDetailed
      },
      weather: {
        windSpeed,
        windDirection,
        pressureHpa,
        airTemp: weather.airTemp ?? 28,
        rainProbability: weather.rainProbability ?? 10,
        windDetailed
      },
      moon: {
        phase: moon.phase,
        illumination: moon.illumination,
        solunarBonus: moon.solunarBonus
      }
    },
    syncStatus: 'pending' // 'pending' | 'synced' | 'failed'
  };
}

/**
 * Compressão de Imagem no Canvas do Navegador para WebP leve (< 100 KB).
 * Reduz fotos de 8 MB para ~80 KB preservando nitidez.
 */
export async function compressImageToWebP(fileOrBlob, maxWidth = 1080, quality = 0.8) {
  if (!fileOrBlob) return null;

  // Fallback seguro se executado em ambiente sem DOM (ex: Node.js)
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    const size = fileOrBlob.size || (fileOrBlob.length ?? 0);
    return {
      blob: fileOrBlob,
      originalSize: size,
      compressedSize: size,
      savedPercentage: 0,
      mimeType: fileOrBlob.type || 'image/webp'
    };
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(fileOrBlob);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve({
              blob: fileOrBlob,
              originalSize: fileOrBlob.size,
              compressedSize: fileOrBlob.size,
              savedPercentage: 0,
              mimeType: fileOrBlob.type || 'image/jpeg'
            });
            return;
          }
          const original = fileOrBlob.size || blob.size;
          const compressed = blob.size;
          const saved = original > compressed ? Math.round(((original - compressed) / original) * 100) : 0;
          resolve({
            blob,
            originalSize: original,
            compressedSize: compressed,
            savedPercentage: saved,
            mimeType: 'image/webp'
          });
        },
        'image/webp',
        quality
      );
    };

    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };

    img.src = url;
  });
}

/**
 * Abstração de Armazenamento IndexedDB para o Diário Secreto.
 * Suporta IndexedDB nativo do navegador ou Mock em memória para testes unitários.
 */
export class DiaryStorage {
  constructor(customIDB = null) {
    this.idb = customIDB || (typeof indexedDB !== 'undefined' ? indexedDB : null);
    this._memoryStore = {
      catches: new Map(),
      syncQueue: new Map()
    };
  }

  async getDB() {
    if (!this.idb) return null; // Modo memória pura caso não haja indexedDB
    return new Promise((resolve, reject) => {
      const request = this.idb.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_CATCHES)) {
          const catchesStore = db.createObjectStore(STORE_CATCHES, { keyPath: 'id' });
          catchesStore.createIndex('uid', 'uid', { unique: false });
          catchesStore.createIndex('createdAt', 'createdAt', { unique: false });
          catchesStore.createIndex('species', 'species', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
          const queueStore = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
          queueStore.createIndex('status', 'status', { unique: false });
          queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async saveCatch(catchRecord) {
    const db = await this.getDB();
    if (!db) {
      this._memoryStore.catches.set(catchRecord.id, catchRecord);
      this._memoryStore.syncQueue.set(catchRecord.id, {
        id: catchRecord.id,
        action: 'UPSERT',
        payload: catchRecord,
        status: 'pending',
        createdAt: Date.now()
      });
      return catchRecord;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CATCHES, STORE_SYNC_QUEUE], 'readwrite');
      tx.oncomplete = () => resolve(catchRecord);
      tx.onerror = () => reject(tx.error);

      const catchStore = tx.objectStore(STORE_CATCHES);
      catchStore.put(catchRecord);

      const queueStore = tx.objectStore(STORE_SYNC_QUEUE);
      queueStore.put({
        id: catchRecord.id,
        action: 'UPSERT',
        payload: catchRecord,
        status: 'pending',
        createdAt: Date.now()
      });
    });
  }

  async getCatches(uid = null) {
    const db = await this.getDB();
    if (!db) {
      let list = Array.from(this._memoryStore.catches.values());
      if (uid) list = list.filter(item => item.uid === uid);
      return list.sort((a, b) => b.createdAt - a.createdAt);
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CATCHES], 'readonly');
      const store = tx.objectStore(STORE_CATCHES);
      const req = store.getAll();
      req.onsuccess = () => {
        let list = req.result || [];
        if (uid) list = list.filter(item => item.uid === uid);
        resolve(list.sort((a, b) => b.createdAt - a.createdAt));
      };
      req.onerror = () => reject(req.error);
    });
  }

  async deleteCatch(catchId) {
    const db = await this.getDB();
    if (!db) {
      this._memoryStore.catches.delete(catchId);
      this._memoryStore.syncQueue.set(`del_${catchId}`, {
        id: `del_${catchId}`,
        targetId: catchId,
        action: 'DELETE',
        status: 'pending',
        createdAt: Date.now()
      });
      return true;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CATCHES, STORE_SYNC_QUEUE], 'readwrite');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);

      tx.objectStore(STORE_CATCHES).delete(catchId);
      tx.objectStore(STORE_SYNC_QUEUE).put({
        id: `del_${catchId}`,
        targetId: catchId,
        action: 'DELETE',
        status: 'pending',
        createdAt: Date.now()
      });
    });
  }

  async getPendingSyncItems() {
    const db = await this.getDB();
    if (!db) {
      return Array.from(this._memoryStore.syncQueue.values()).filter(i => i.status === 'pending');
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_SYNC_QUEUE], 'readonly');
      const store = tx.objectStore(STORE_SYNC_QUEUE);
      const req = store.getAll();
      req.onsuccess = () => {
        const pending = (req.result || []).filter(item => item.status === 'pending');
        resolve(pending);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async markSyncItemComplete(queueId, catchId = null) {
    const db = await this.getDB();
    if (!db) {
      this._memoryStore.syncQueue.delete(queueId);
      if (catchId && this._memoryStore.catches.has(catchId)) {
        this._memoryStore.catches.get(catchId).syncStatus = 'synced';
      }
      return true;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_CATCHES, STORE_SYNC_QUEUE], 'readwrite');
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);

      tx.objectStore(STORE_SYNC_QUEUE).delete(queueId);
      if (catchId) {
        const catchStore = tx.objectStore(STORE_CATCHES);
        const req = catchStore.get(catchId);
        req.onsuccess = () => {
          if (req.result) {
            const item = req.result;
            item.syncStatus = 'synced';
            catchStore.put(item);
          }
        };
      }
    });
  }
}

/**
 * Sincronizador de Fila em Background quando o app volta a ficar Online.
 */
export async function syncPendingCatches(storage, uploaderFn) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, pending: (await storage.getPendingSyncItems()).length, offline: true };
  }

  const items = await storage.getPendingSyncItems();
  let count = 0;

  for (const item of items) {
    try {
      if (uploaderFn) {
        await uploaderFn(item);
      }
      const targetId = item.action === 'UPSERT' ? item.payload?.id : item.targetId;
      await storage.markSyncItemComplete(item.id, targetId);
      count++;
    } catch {
      // Se falhar o upload individual, mantém pendente para a próxima tentativa
    }
  }

  return { synced: count, remaining: items.length - count, offline: false };
}

/**
 * Análise de Inteligência e Padrão Pessoal de Pesca (Lock-in do Pescador).
 * Correlaciona espécies capturadas com a maré mais produtiva, fase da lua e vento.
 */
export function analyzePersonalPatterns(catches = []) {
  if (!catches || catches.length === 0) {
    return {
      totalCatches: 0,
      favoriteSpecies: 'Nenhum registro ainda',
      bestTide: 'Aguardando dados',
      bestMoon: 'Aguardando dados',
      speciesBreakdown: {},
      summaryText: 'Comece a fotografar suas capturas para o Maré Certa revelar seus padrões secretos de pesca.'
    };
  }

  const speciesMap = {};
  const tideMap = {};
  const moonMap = {};

  for (const c of catches) {
    const sp = c.species || 'Outros';
    speciesMap[sp] = (speciesMap[sp] || 0) + 1;

    const td = c.telemetry?.tide?.status || 'estofo';
    tideMap[td] = (tideMap[td] || 0) + 1;

    const mn = c.telemetry?.moon?.phase || 'Nova';
    moonMap[mn] = (moonMap[mn] || 0) + 1;
  }

  const topSpecies = Object.entries(speciesMap).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Costeiro';
  const topTide = Object.entries(tideMap).sort((a, b) => b[1] - a[1])[0]?.[0] || 'enchente';
  const topMoon = Object.entries(moonMap).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Cheia';

  const tideLabels = {
    enchente: 'Maré de Enchente',
    vazante: 'Maré de Vazante',
    estofo_alta: 'Estofo da Alta',
    estofo_baixa: 'Estofo da Baixa',
    estofo: 'Estofo da Maré'
  };

  const pct = Math.round((speciesMap[topSpecies] / catches.length) * 100);

  return {
    totalCatches: catches.length,
    favoriteSpecies: topSpecies,
    bestTide: tideLabels[topTide] || topTide,
    bestMoon: topMoon,
    speciesBreakdown: speciesMap,
    summaryText: `Seu padrão secreto: ${pct}% das suas capturas de ${topSpecies} ocorreram na ${tideLabels[topTide] || topTide} sob Lua ${topMoon}.`
  };
}
