// Fotos das espécies via API pública do iNaturalist (sem chave, CORS liberado).
// As imagens são de usuários da comunidade, com licenças Creative Commons:
// sempre exibimos a atribuição retornada pela API.

const API = 'https://api.inaturalist.org/v1/taxa';
const CACHE_KEY = 'mare-certa-species-photos-v1';
const TTL = 14 * 24 * 60 * 60 * 1000;
const memory = new Map();

function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { return {}; }
}

function writeCache(taxon, value) {
  try {
    const cache = readCache();
    cache[taxon] = { ...value, savedAt: Date.now() };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch { /* armazenamento cheio ou indisponível: segue só com memória */ }
}

/** Converte a resposta da API em { url, attribution, link } ou null. */
export function parseTaxonPhoto(payload, taxon) {
  const results = Array.isArray(payload?.results) ? payload.results : [];
  const wanted = String(taxon || '').toLowerCase();
  const match = results.find(r => String(r?.name || '').toLowerCase() === wanted && r.default_photo) || results.find(r => r?.default_photo);
  const photo = match?.default_photo;
  const url = photo?.medium_url || photo?.url;
  if (!url) return null;
  return {
    url: url.replace('/square.', '/medium.'),
    attribution: photo.attribution || 'iNaturalist',
    link: match.id ? `https://www.inaturalist.org/taxa/${match.id}` : 'https://www.inaturalist.org/'
  };
}

export function loadSpeciesPhoto(taxon) {
  if (!taxon) return Promise.resolve(null);
  if (memory.has(taxon)) return memory.get(taxon);
  const cached = readCache()[taxon];
  if (cached?.url && Date.now() - (cached.savedAt || 0) < TTL) {
    const hit = Promise.resolve(cached);
    memory.set(taxon, hit);
    return hit;
  }
  const request = fetch(`${API}?q=${encodeURIComponent(taxon)}&rank=species&per_page=3&locale=pt-BR`)
    .then(response => { if (!response.ok) throw new Error(String(response.status)); return response.json(); })
    .then(payload => {
      const photo = parseTaxonPhoto(payload, taxon);
      if (photo) writeCache(taxon, photo);
      return photo;
    })
    .catch(() => { memory.delete(taxon); return null; });
  memory.set(taxon, request);
  return request;
}

const dynamicSearchMemory = new Map();

/**
 * Converte resultados da API iNaturalist (Actinopterygii / Elasmobranchii)
 * em cards compatíveis com o catálogo de espécies do Maré Certa.
 */
export function parseDynamicFishTaxa(payload, queryText = '', region = 'all', water = 'all') {
  const results = Array.isArray(payload?.results) ? payload.results : [];
  const items = [];
  for (const r of results) {
    if (!r || !r.name) continue;
    const iconic = String(r.iconic_taxon_name || '').toLowerCase();
    if (iconic && !['actinopterygii', 'animalia', 'arachnida', 'mollusca'].includes(iconic)) continue;

    const ptName = r.preferred_common_name
      ? r.preferred_common_name.charAt(0).toUpperCase() + r.preferred_common_name.slice(1)
      : r.name;
    const sciName = r.name;
    const photo = r.default_photo;
    const photoUrl = (photo?.medium_url || photo?.url || '').replace('/square.', '/medium.');
    if (photoUrl) {
      writeCache(sciName, {
        url: photoUrl,
        attribution: photo?.attribution || 'iNaturalist',
        link: r.id ? `https://www.inaturalist.org/taxa/${r.id}` : 'https://www.inaturalist.org/'
      });
    }

    const isFreshwaterHint = /rio|doce|cichla|hoplias|salminus|pimelod|charac|astyanax|leporinus|cyprin|oreochromis|tilapia/i.test(`${ptName} ${sciName} ${queryText}`);
    const resolvedWater = water !== 'all' ? water : (isFreshwaterHint ? 'rio' : 'mar');

    items.push({
      id: `global-${r.id || sciName.toLowerCase().replace(/\s+/g, '-')}`,
      name: ptName !== sciName ? `${ptName}` : sciName,
      scientific: sciName,
      photoTaxon: sciName,
      waterType: resolvedWater,
      regions: region && region !== 'all' ? [region] : ['norte', 'nordeste', 'sudeste', 'sul'],
      zone: resolvedWater === 'rio' ? 'canais' : 'estruturas',
      zoneLabel: resolvedWater === 'rio' ? '🏞️ Rio & Água Doce · Global' : '🌊 Mar & Costeira · Global',
      baits: resolvedWater === 'rio' ? ['Artificial', 'Isca Viva', 'Massa', 'Camarão'] : ['Camarão', 'Sardinha', 'Lula', 'Artificial'],
      hook: 'Anzol Chinu / Maruseigo ou Circle Hook ajustado ao porte da boca',
      minSize: 'Consulte norma local · Pesque e solte',
      bestTide: resolvedWater === 'rio' ? 'Amanhecer e entardecer nas margens e canais' : 'Duas horas antes da preamar com movimento de maré',
      tip: `Espécie localizada via Busca Dinâmica Global (Taxon #${r.id || 'API'}). Pratique a pesca esportiva consciente e respeite o período de defeso.`,
      isDynamicGlobal: true
    });
  }
  return items;
}

/**
 * Busca espécies de peixes sob demanda na API global do iNaturalist (taxon_id=47178 Actinopterygii).
 * Só executa requisição quando o usuário pesquisa ativamente por um nome na barra de busca.
 */
export function searchGlobalSpeciesAPI(query, { region = 'all', water = 'all' } = {}) {
  const clean = String(query || '').trim();
  if (clean.length < 3) return Promise.resolve([]);
  const key = `${clean.toLowerCase()}::${region}::${water}`;
  if (dynamicSearchMemory.has(key)) return dynamicSearchMemory.get(key);

  const url = `${API}?q=${encodeURIComponent(clean)}&taxon_id=47178&rank=species,genus&per_page=8&locale=pt-BR`;
  const req = fetch(url)
    .then(res => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    })
    .then(payload => parseDynamicFishTaxa(payload, clean, region, water))
    .catch(() => {
      dynamicSearchMemory.delete(key);
      return [];
    });

  dynamicSearchMemory.set(key, req);
  return req;
}
