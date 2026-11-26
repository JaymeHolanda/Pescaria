import { detectPartnerStore, normalizeAffiliateUrl } from './loja-model.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

/**
 * Sanitiza qualquer valor textual para inserção segura em HTML,
 * neutralizando tags, scripts e injeção de atributos (XSS).
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"'`]/g, (char) => HTML_ESCAPE_MAP[char]);
}

function sanitizeImagePath(image) {
  const raw = String(image ?? '').trim();
  if (!raw) return '';
  if (/^(javascript|vbscript|data):/i.test(raw)) return '';
  return raw;
}

/**
 * Renderiza os botões/pills de categorias com contagem de itens.
 */
export function renderCategoryPills(categories = [], counts = {}, activeCategory = 'todos') {
  const active = String(activeCategory || 'todos');
  const totalCount = Number(counts?.todos ?? 0);

  const items = [
    { id: 'todos', label: 'Todos', icon: '🎣', count: totalCount },
    ...categories.map((cat) => ({
      id: String(cat.id || ''),
      label: String(cat.label || cat.id || ''),
      icon: String(cat.icon || '⚓'),
      count: Number(counts?.[cat.id] ?? 0)
    }))
  ];

  return items
    .map((item) => {
      const isSelected = item.id === active;
      return `<button
        type="button"
        class="loja-cat-pill${isSelected ? ' is-active' : ''}"
        role="tab"
        aria-selected="${isSelected ? 'true' : 'false'}"
        data-category="${escapeHtml(item.id)}"
      >
        <span aria-hidden="true">${escapeHtml(item.icon)}</span>
        <span>${escapeHtml(item.label)}</span>
        <span class="loja-cat-count">${escapeHtml(item.count)}</span>
      </button>`;
    })
    .join('');
}

/**
 * Renderiza um card individual de produto de afiliação com proteção contra XSS
 * e atributos obrigatórios de afiliado (`target="_blank"` + `rel="noopener noreferrer sponsored nofollow"`).
 */
export function renderProductCard(product = {}) {
  const safeId = escapeHtml(product.id || '');
  const safeTitle = escapeHtml(product.title || 'Equipamento de Pesca');
  const safeDesc = escapeHtml(product.description || '');
  const safeImage = escapeHtml(sanitizeImagePath(product.image));
  const safeUrl = normalizeAffiliateUrl(product.affiliateUrl);
  const storeName = detectPartnerStore(safeUrl || product.affiliateUrl, product.store);
  const safeStore = escapeHtml(storeName);
  const safeBadge = product.badge ? escapeHtml(product.badge) : '';
  const safePriceHint = product.priceHint ? escapeHtml(product.priceHint) : '';

  const offerCta = safeUrl
    ? `<a
        class="loja-btn-primary"
        href="${escapeHtml(safeUrl)}"
        target="_blank"
        rel="noopener noreferrer sponsored nofollow"
        aria-label="Ver oferta de ${safeTitle} em ${safeStore}"
      >Ver oferta na loja <span aria-hidden="true">↗</span></a>`
    : `<span class="loja-btn-primary is-disabled" aria-disabled="true">Oferta indisponível</span>`;

  return `<article class="loja-card" data-product-id="${safeId}">
    <div class="loja-card-media">
      <img
        class="loja-card-img"
        src="${safeImage}"
        alt="${safeTitle}"
        loading="lazy"
        decoding="async"
      />
      <div class="loja-card-badges">
        ${safeBadge ? `<span class="loja-badge-highlight">${safeBadge}</span>` : ''}
        <span class="loja-badge-store">${safeStore}</span>
      </div>
    </div>
    <div class="loja-card-body">
      <h3 class="loja-card-title">${safeTitle}</h3>
      <p class="loja-card-desc">${safeDesc}</p>
      ${safePriceHint ? `<p class="loja-card-price">${safePriceHint}</p>` : ''}
      <div class="loja-card-actions">
        ${offerCta}
        <button
          type="button"
          class="loja-btn-secondary"
          data-open-product="${safeId}"
        >Detalhes</button>
      </div>
    </div>
  </article>`;
}

/**
 * Renderiza a grade de produtos ou um estado vazio amigável com ação para limpar filtros.
 */
export function renderProductsGrid(products = []) {
  if (!Array.isArray(products) || products.length === 0) {
    return `<div class="loja-empty-state" role="status">
      <div class="loja-empty-icon" aria-hidden="true">🎣</div>
      <h3>Nenhum equipamento encontrado</h3>
      <p>Não encontramos produtos com esse filtro ou termo de busca. Limpe os filtros para ver toda a curadoria.</p>
      <button type="button" class="loja-btn-primary" data-reset-filters>Limpar filtros</button>
    </div>`;
  }

  return products.map((product) => renderProductCard(product)).join('');
}

/**
 * Renderiza o conteúdo do modal de visualização rápida do produto.
 */
export function renderProductModalContent(product = {}) {
  const safeTitle = escapeHtml(product.title || 'Equipamento de Pesca');
  const safeDesc = escapeHtml(product.description || '');
  const safeImage = escapeHtml(sanitizeImagePath(product.image));
  const safeUrl = normalizeAffiliateUrl(product.affiliateUrl);
  const storeName = detectPartnerStore(safeUrl || product.affiliateUrl, product.store);
  const safeStore = escapeHtml(storeName);
  const safeBadge = product.badge ? escapeHtml(product.badge) : '';
  const safePriceHint = product.priceHint ? escapeHtml(product.priceHint) : '';

  const offerButton = safeUrl
    ? `<a
        class="loja-btn-primary"
        href="${escapeHtml(safeUrl)}"
        target="_blank"
        rel="noopener noreferrer sponsored nofollow"
      >Ir para oferta em ${safeStore} <span aria-hidden="true">↗</span></a>`
    : `<span class="loja-btn-primary is-disabled" aria-disabled="true">Link temporariamente indisponível</span>`;

  return `<div class="loja-product-modal-grid">
    <div class="loja-product-modal-media">
      <img src="${safeImage}" alt="${safeTitle}" decoding="async" />
    </div>
    <div class="loja-product-modal-info">
      <div class="loja-product-modal-badges">
        ${safeBadge ? `<span class="loja-badge-highlight">${safeBadge}</span>` : ''}
        <span class="loja-badge-store">${safeStore}</span>
      </div>
      <h2 id="productModalTitle">${safeTitle}</h2>
      <p class="loja-product-modal-desc">${safeDesc}</p>
      ${safePriceHint ? `<p class="loja-product-modal-price">${safePriceHint}</p>` : ''}
      ${offerButton}
      <p class="loja-product-modal-note">
        Você será redirecionado para <strong>${safeStore}</strong> em uma nova aba. Preço, disponibilidade e entrega são de responsabilidade da loja parceira.
      </p>
    </div>
  </div>`;
}

/**
 * Gera o texto resumido de resultados filtrados.
 */
export function renderResultsSummary(visibleCount, totalCount, activeLabel = 'Todos', query = '') {
  const visible = Number(visibleCount || 0);
  const total = Number(totalCount || 0);
  const trimmedQuery = String(query || '').trim();
  const label = String(activeLabel || 'Todos').trim();

  if (visible === 0) {
    if (trimmedQuery) {
      return `Nenhum equipamento encontrado para "${trimmedQuery}".`;
    }
    return `Nenhum equipamento encontrado em ${label}.`;
  }

  const unit = visible === 1 ? 'equipamento' : 'equipamentos';
  const parts = [`Mostrando ${visible} de ${total} ${unit}`];

  if (label && label.toLowerCase() !== 'todos') {
    parts.push(`em ${label}`);
  }
  if (trimmedQuery) {
    parts.push(`para "${trimmedQuery}"`);
  }

  return `${parts.join(' ')}.`;
}
