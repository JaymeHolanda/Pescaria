/**
 * Camada de lógica pura, segurança de links de afiliados e dados estruturados
 * da vitrine `loja.horadamare.com.br`.
 */

const PARTNER_HOST_RULES = [
  {
    name: 'Mercado Livre',
    domains: ['mercadolivre.com.br', 'mercadolibre.com', 'mercadolivre.com', 'meli.la']
  },
  {
    name: 'Amazon',
    domains: ['amazon.com.br', 'amazon.com', 'amzn.to', 'a.co']
  },
  {
    name: 'Shopee',
    domains: ['shopee.com.br', 'shopee.com', 'shope.ee']
  },
  {
    name: 'AliExpress',
    domains: ['aliexpress.com', 'aliexpress.us', 'aliexpress.ru']
  },
  {
    name: 'Magalu',
    domains: ['magazineluiza.com.br', 'magazinevoce.com.br', 'magalu.com', 'magalu.com.br']
  },
  {
    name: 'Decathlon',
    domains: ['decathlon.com.br', 'decathlon.com']
  }
];

const UNSAFE_SCHEME_PATTERN = /^\s*(javascript|data|vbscript|file|blob)\s*:/i;
const CONTROL_CHARS_PATTERN = /[\u0000-\u001F\u007F]/;

function normalizeSearchText(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseTimestamp(dateValue) {
  if (typeof dateValue !== 'string' || !dateValue.trim()) return 0;
  const time = Date.parse(dateValue);
  return Number.isFinite(time) ? time : 0;
}

function hostMatchesDomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

/**
 * Normaliza e valida um link de afiliado aceitando estritamente `https://` ou `http://`.
 * Bloqueia `javascript:`, `data:`, `vbscript:` e URLs malformadas.
 * @param {string} url
 * @returns {string} URL normalizada ou string vazia se inválida/insegura.
 */
export function normalizeAffiliateUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || CONTROL_CHARS_PATTERN.test(trimmed)) return '';
  if (UNSAFE_SCHEME_PATTERN.test(trimmed)) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (!parsed.hostname) {
      return '';
    }
    return parsed.href;
  } catch {
    return '';
  }
}

/**
 * Detecta o nome amigável da loja parceira a partir do domínio da URL.
 * @param {string} url
 * @param {string} [fallbackStore]
 * @returns {string}
 */
export function detectPartnerStore(url, fallbackStore = '') {
  const safeUrl = normalizeAffiliateUrl(url);
  if (safeUrl) {
    try {
      const hostname = new URL(safeUrl).hostname.toLowerCase().replace(/^www\./, '');
      for (const rule of PARTNER_HOST_RULES) {
        if (rule.domains.some((domain) => hostMatchesDomain(hostname, domain))) {
          return rule.name;
        }
      }
    } catch {
      // Fallback tratado abaixo
    }
  }

  if (typeof fallbackStore === 'string' && fallbackStore.trim()) {
    return fallbackStore.trim();
  }
  return 'Loja Parceira';
}

/**
 * Valida a estrutura mínima e segurança de um produto do catálogo.
 * @param {object} product
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateProduct(product) {
  const errors = [];

  if (!product || typeof product !== 'object' || Array.isArray(product)) {
    return { valid: false, errors: ['Produto deve ser um objeto válido.'] };
  }

  if (typeof product.id !== 'string' || !product.id.trim()) {
    errors.push('Campo obrigatório "id" ausente ou inválido.');
  }

  if (typeof product.title !== 'string' || !product.title.trim()) {
    errors.push('Campo obrigatório "title" ausente ou inválido.');
  }

  if (typeof product.image !== 'string' || !product.image.trim()) {
    errors.push('Campo obrigatório "image" ausente ou inválido.');
  } else if (
    CONTROL_CHARS_PATTERN.test(product.image) ||
    UNSAFE_SCHEME_PATTERN.test(product.image)
  ) {
    errors.push('Campo "image" contém esquema ou caracteres inseguros.');
  }

  if (!normalizeAffiliateUrl(product.affiliateUrl)) {
    errors.push('Campo "affiliateUrl" deve ser uma URL http:// ou https:// válida e segura.');
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Filtra produtos por categoria, termo de busca (ignorando acentos e maiúsculas) e loja parceira.
 * @param {Array<object>} products
 * @param {{ category?: string, query?: string, store?: string }} [options]
 * @returns {Array<object>}
 */
export function filterProducts(products, { category = 'todos', query = '', store = 'todas' } = {}) {
  if (!Array.isArray(products)) return [];

  const normalizedCategory = normalizeSearchText(category || 'todos') || 'todos';
  const normalizedStore = normalizeSearchText(store || 'todas') || 'todas';
  const normalizedQuery = normalizeSearchText(query);
  const queryTokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];

  return products.filter((product) => {
    if (!product || typeof product !== 'object') return false;

    if (normalizedCategory !== 'todos') {
      const productCategory = normalizeSearchText(product.category);
      if (productCategory !== normalizedCategory) return false;
    }

    const resolvedStore = detectPartnerStore(product.affiliateUrl, product.store);
    if (normalizedStore !== 'todas') {
      const matchesResolved = normalizeSearchText(resolvedStore) === normalizedStore;
      const matchesRaw = normalizeSearchText(product.store) === normalizedStore;
      if (!matchesResolved && !matchesRaw) return false;
    }

    if (queryTokens.length > 0) {
      const searchable = normalizeSearchText(
        [product.title, product.description, product.store, resolvedStore, product.badge]
          .filter((field) => typeof field === 'string' && field.trim())
          .join(' ')
      );
      if (!queryTokens.every((token) => searchable.includes(token))) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Ordena produtos sem mutar o array original.
 * Suporta: 'featured' (destaques primeiro, depois mais recentes), 'recent' (`addedAt` desc), 'title' (A–Z pt-BR).
 * @param {Array<object>} products
 * @param {'featured'|'recent'|'title'} [sortBy='featured']
 * @returns {Array<object>}
 */
export function sortProducts(products, sortBy = 'featured') {
  if (!Array.isArray(products)) return [];

  const copy = [...products];
  const compareTitles = (a, b) =>
    String(a?.title || '').localeCompare(String(b?.title || ''), 'pt-BR', {
      sensitivity: 'base'
    });

  if (sortBy === 'title') {
    return copy.sort(compareTitles);
  }

  if (sortBy === 'recent') {
    return copy.sort((a, b) => {
      const diffDate = parseTimestamp(b?.addedAt) - parseTimestamp(a?.addedAt);
      if (diffDate !== 0) return diffDate;
      const diffFeatured = Number(Boolean(b?.featured)) - Number(Boolean(a?.featured));
      if (diffFeatured !== 0) return diffFeatured;
      return compareTitles(a, b);
    });
  }

  // Padrão: 'featured'
  return copy.sort((a, b) => {
    const diffFeatured = Number(Boolean(b?.featured)) - Number(Boolean(a?.featured));
    if (diffFeatured !== 0) return diffFeatured;
    const diffDate = parseTimestamp(b?.addedAt) - parseTimestamp(a?.addedAt);
    if (diffDate !== 0) return diffDate;
    return compareTitles(a, b);
  });
}

/**
 * Calcula a contagem total (`todos`) e por categoria de um conjunto de produtos.
 * @param {Array<object>} products
 * @param {Array<{ id: string }>} [categories]
 * @returns {Record<string, number>}
 */
export function getCategoryCounts(products, categories = []) {
  const list = Array.isArray(products) ? products : [];
  const counts = { todos: list.length };

  if (Array.isArray(categories)) {
    for (const category of categories) {
      if (category && typeof category.id === 'string' && category.id.trim()) {
        counts[category.id] = 0;
      }
    }
  }

  for (const product of list) {
    if (!product || typeof product.category !== 'string' || !product.category.trim()) continue;
    const catId = product.category.trim();
    counts[catId] = (counts[catId] || 0) + 1;
  }

  return counts;
}

function resolveAbsoluteImageUrl(imagePath, baseUrl) {
  if (typeof imagePath !== 'string' || !imagePath.trim()) return '';
  if (UNSAFE_SCHEME_PATTERN.test(imagePath) || CONTROL_CHARS_PATTERN.test(imagePath)) return '';
  try {
    return new URL(imagePath.trim(), baseUrl).href;
  } catch {
    return imagePath.trim();
  }
}

/**
 * Monta objeto JSON-LD Schema.org (`CollectionPage` + `ItemList` de `Product`/`Offer`)
 * apenas com produtos que possuem URL de afiliado segura.
 * @param {Array<object>} products
 * @param {{ brandName?: string, siteUrl?: string }} [siteConfig]
 * @returns {object}
 */
export function buildProductJsonLd(products, siteConfig = {}) {
  const brandName =
    typeof siteConfig?.brandName === 'string' && siteConfig.brandName.trim()
      ? siteConfig.brandName.trim()
      : 'Hora da Maré';
  const siteUrl =
    normalizeAffiliateUrl(siteConfig?.siteUrl) || 'https://loja.horadamare.com.br/';

  const safeItems = (Array.isArray(products) ? products : [])
    .filter((product) => validateProduct(product).valid)
    .map((product, index) => {
      const safeUrl = normalizeAffiliateUrl(product.affiliateUrl);
      const sellerName = detectPartnerStore(safeUrl, product.store);
      const imageUrl = resolveAbsoluteImageUrl(product.image, siteUrl);

      const item = {
        '@type': 'Product',
        name: product.title.trim(),
        description:
          typeof product.description === 'string' ? product.description.trim() : '',
        image: imageUrl,
        offers: {
          '@type': 'Offer',
          url: safeUrl,
          availability: 'https://schema.org/InStock',
          seller: {
            '@type': 'Organization',
            name: sellerName
          }
        }
      };

      if (typeof product.category === 'string' && product.category.trim()) {
        item.category = product.category.trim();
      }

      return {
        '@type': 'ListItem',
        position: index + 1,
        item
      };
    });

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `${brandName} — Equipamentos de Pesca Recomendados`,
    url: siteUrl,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: safeItems.length,
      itemListElement: safeItems
    }
  };
}
