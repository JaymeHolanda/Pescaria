import { LOJA_CATEGORIES, LOJA_PRODUCTS, LOJA_SITE_CONFIG } from './products-data.js';
import {
  buildProductJsonLd,
  detectPartnerStore,
  filterProducts,
  getCategoryCounts,
  normalizeAffiliateUrl,
  sortProducts
} from './loja-model.js';
import {
  escapeHtml,
  renderCategoryPills,
  renderProductModalContent,
  renderProductsGrid,
  renderResultsSummary
} from './loja-view.js';

const LEGAL_DOCUMENTS = {
  terms: {
    badge: 'TERMOS DE USO',
    title: 'Termos de Uso — Loja Oficial Hora da Maré',
    html: `
      <p>A <strong>loja.horadamare.com.br</strong> atua exclusivamente como uma vitrine informativa e curadoria de equipamentos recomendados para pesca costeira e surfcasting.</p>
      <h3>1. Ausência de venda direta</h3>
      <p>O Hora da Maré não comercializa produtos diretamente, não processa pagamentos, não realiza entregas e não mantém estoque próprio. Ao clicar em "Ver oferta na loja", você é direcionado para o site oficial da loja parceira.</p>
      <h3>2. Preços, disponibilidade e garantias</h3>
      <p>Valores indicativos, promoções, prazos de entrega, trocas e garantias são definidos exclusivamente pela loja parceira de destino e podem mudar sem aviso prévio.</p>
      <h3>3. Uso consciente</h3>
      <p>Verifique sempre as especificações técnicas, avaliações e condições comerciais diretamente na loja parceira antes de finalizar sua compra.</p>
    `
  },
  privacy: {
    badge: 'PRIVACIDADE · LGPD',
    title: 'Política de Privacidade (LGPD)',
    html: `
      <p>A <strong>loja.horadamare.com.br</strong> respeita integralmente a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).</p>
      <h3>1. Coleta mínima de dados</h3>
      <p>Esta vitrine não solicita criação de conta, formulários pessoais nem dados bancários. Toda a navegação de filtros e busca acontece localmente no seu navegador.</p>
      <h3>2. Redirecionamento para parceiros</h3>
      <p>Ao clicar em links de ofertas, você acessa plataformas externas (como Amazon, Mercado Livre, Shopee e demais lojas parceiras), que possuem suas próprias políticas de privacidade e cookies.</p>
      <h3>3. Canal do Encarregado (DPO)</h3>
      <p>Para dúvidas ou solicitações relacionadas à LGPD, entre em contato pelo e-mail <a href="mailto:${escapeHtml(LOJA_SITE_CONFIG.contactEmail)}">${escapeHtml(LOJA_SITE_CONFIG.contactEmail)}</a>.</p>
    `
  },
  affiliate: {
    badge: 'TRANSPARÊNCIA DE AFILIAÇÃO',
    title: 'Aviso sobre Links de Afiliados',
    html: `
      <p>Para manter o <strong>Hora da Maré</strong> gratuito para toda a comunidade de pescadores, participamos de programas de afiliados de lojas confiáveis do varejo brasileiro e internacional.</p>
      <h3>Como funciona na prática?</h3>
      <p>Os botões de oferta nesta página contêm links de afiliação (<code>rel="sponsored nofollow"</code>). Caso você realize uma compra após clicar, a loja parceira pode repassar uma comissão ao Hora da Maré.</p>
      <h3>Isso aumenta o preço do produto?</h3>
      <p><strong>Não.</strong> Você paga exatamente o mesmo preço exibido pela loja parceira, mantendo todos os seus direitos de consumidor, garantias e promoções vigentes na loja escolhida.</p>
    `
  }
};

function resolveAssetUrl(imagePath) {
  const raw = String(imagePath || '').trim();
  if (!raw || /^(https?:)?\/\//i.test(raw) || raw.startsWith('./dist/')) return raw;
  if (raw.startsWith('./assets/') && typeof import.meta !== 'undefined' && import.meta.url) {
    try {
      const scriptUrl = new URL(import.meta.url);
      if (/\/dist\/[^/]+$/i.test(scriptUrl.pathname)) {
        return `./dist/${raw.slice(2)}`;
      }
    } catch {
      // Mantém caminho relativo original
    }
  }
  return raw;
}

function getInitialState() {
  const params = new URLSearchParams(window.location.search);
  const requestedCategory = params.get('categoria') || 'todos';
  const validCategoryIds = new Set(['todos', ...LOJA_CATEGORIES.map((c) => c.id)]);
  const category = validCategoryIds.has(requestedCategory) ? requestedCategory : 'todos';
  const query = (params.get('q') || '').slice(0, 80);
  const sortParam = params.get('ordem') || 'featured';
  const sortBy = ['featured', 'recent', 'title'].includes(sortParam) ? sortParam : 'featured';
  return { category, query, sortBy };
}

function injectStructuredData() {
  const scriptEl = document.getElementById('lojaJsonLd');
  if (!scriptEl) return;
  const jsonLd = buildProductJsonLd(LOJA_PRODUCTS, LOJA_SITE_CONFIG);
  scriptEl.textContent = JSON.stringify(jsonLd);
}

function renderFooterCategories(container) {
  if (!container) return;
  const partnerLinkHtml = `<li>
    <a
      href="${escapeHtml(LOJA_SITE_CONFIG.whatsappUrl)}?text=Ol%C3%A1!%20Tenho%20interesse%20em%20parcerias%20na%20Loja%20Hora%20da%20Mar%C3%A9."
      target="_blank"
      rel="noopener noreferrer"
      class="footer-link footer-highlight-link"
    >Parcerias &amp; Anúncios ↗</a>
  </li>`;

  const catLinksHtml = [
    `<li><a href="#vitrine" class="footer-link" data-footer-category="todos">Ver todos os produtos</a></li>`,
    ...LOJA_CATEGORIES.map(
      (cat) =>
        `<li><a href="#vitrine" class="footer-link" data-footer-category="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</a></li>`
    ),
    partnerLinkHtml
  ].join('');

  container.innerHTML = catLinksHtml;
}

function initLojaApp() {
  const state = getInitialState();

  const categoryPillsEl = document.getElementById('lojaCategoryPills');
  const productsGridEl = document.getElementById('lojaProductsGrid');
  const searchInputEl = document.getElementById('lojaSearchInput');
  const searchClearBtnEl = document.getElementById('lojaSearchClearBtn');
  const sortSelectEl = document.getElementById('lojaSortSelect');
  const resultsSummaryEl = document.getElementById('lojaResultsSummary');
  const resetFiltersBtnEl = document.getElementById('lojaResetFiltersBtn');
  const heroCatalogCountEl = document.getElementById('heroCatalogCount');
  const footerCategoriesListEl = document.getElementById('footerCategoriesList');

  const productModalEl = document.getElementById('productModal');
  const productModalBodyEl = document.getElementById('productModalBody');
  const productModalCloseEl = document.getElementById('productModalClose');

  const legalModalEl = document.getElementById('legalModal');
  const legalModalBadgeEl = document.getElementById('legalModalBadge');
  const legalModalTitleEl = document.getElementById('legalModalTitle');
  const legalModalBodyEl = document.getElementById('legalModalBody');
  const legalModalCloseEl = document.getElementById('legalModalClose');

  let lastTriggerEl = null;

  const normalizedProducts = LOJA_PRODUCTS.map((item) => {
    const safeUrl = normalizeAffiliateUrl(item.affiliateUrl);
    return {
      ...item,
      image: resolveAssetUrl(item.image),
      affiliateUrl: safeUrl,
      store: detectPartnerStore(safeUrl || item.affiliateUrl, item.store)
    };
  });

  const categoryCounts = getCategoryCounts(normalizedProducts, LOJA_CATEGORIES);
  const categoryLabelMap = new Map([
    ['todos', 'Todos'],
    ...LOJA_CATEGORIES.map((cat) => [cat.id, cat.label])
  ]);

  injectStructuredData();
  renderFooterCategories(footerCategoriesListEl);

  if (heroCatalogCountEl) {
    const total = normalizedProducts.length;
    heroCatalogCountEl.textContent = `${total} ${total === 1 ? 'equipamento selecionado' : 'equipamentos selecionados'}`;
  }

  if (searchInputEl && state.query) {
    searchInputEl.value = state.query;
  }
  if (sortSelectEl) {
    sortSelectEl.value = state.sortBy;
  }

  function render() {
    if (categoryPillsEl) {
      categoryPillsEl.innerHTML = renderCategoryPills(LOJA_CATEGORIES, categoryCounts, state.category);
    }

    const filtered = filterProducts(normalizedProducts, {
      category: state.category,
      query: state.query
    });
    const ordered = sortProducts(filtered, state.sortBy);

    if (productsGridEl) {
      productsGridEl.innerHTML = renderProductsGrid(ordered);
    }

    if (resultsSummaryEl) {
      const activeLabel = categoryLabelMap.get(state.category) || 'Todos';
      resultsSummaryEl.textContent = renderResultsSummary(
        ordered.length,
        normalizedProducts.length,
        activeLabel,
        state.query
      );
    }

    const hasActiveFilter = state.category !== 'todos' || state.query.trim() !== '' || state.sortBy !== 'featured';
    if (resetFiltersBtnEl) {
      resetFiltersBtnEl.hidden = !hasActiveFilter;
    }
    if (searchClearBtnEl) {
      searchClearBtnEl.hidden = state.query.trim() === '';
    }
  }

  function resetFilters() {
    state.category = 'todos';
    state.query = '';
    state.sortBy = 'featured';
    if (searchInputEl) searchInputEl.value = '';
    if (sortSelectEl) sortSelectEl.value = 'featured';
    render();
  }

  function syncModalBodyLock() {
    const anyOpen =
      (productModalEl && !productModalEl.hidden) ||
      (legalModalEl && !legalModalEl.hidden);
    document.body.classList.toggle('modal-open', Boolean(anyOpen));
  }

  function closeModal(modalEl) {
    if (!modalEl || modalEl.hidden) return;
    modalEl.hidden = true;
    syncModalBodyLock();
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
      lastTriggerEl = null;
    }
  }

  function openProductModal(productId, triggerEl) {
    if (!productModalEl || !productModalBodyEl) return;
    const product = normalizedProducts.find((item) => item.id === productId);
    if (!product) return;

    lastTriggerEl = triggerEl || document.activeElement;
    productModalBodyEl.innerHTML = renderProductModalContent(product);
    productModalEl.hidden = false;
    syncModalBodyLock();
    if (productModalCloseEl) productModalCloseEl.focus();
  }

  function openLegalModal(docKey, triggerEl) {
    if (!legalModalEl || !legalModalBodyEl || !legalModalTitleEl) return;
    const doc = LEGAL_DOCUMENTS[docKey] || LEGAL_DOCUMENTS.terms;
    lastTriggerEl = triggerEl || document.activeElement;

    if (legalModalBadgeEl) legalModalBadgeEl.textContent = doc.badge;
    legalModalTitleEl.textContent = doc.title;
    legalModalBodyEl.innerHTML = doc.html;
    legalModalEl.hidden = false;
    syncModalBodyLock();
    if (legalModalCloseEl) legalModalCloseEl.focus();
  }

  // Eventos de categoria (pills principais)
  categoryPillsEl?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-category]');
    if (!btn) return;
    state.category = btn.getAttribute('data-category') || 'todos';
    render();
  });

  // Eventos de busca em tempo real
  searchInputEl?.addEventListener('input', (event) => {
    state.query = event.target.value || '';
    render();
  });

  searchClearBtnEl?.addEventListener('click', () => {
    state.query = '';
    if (searchInputEl) {
      searchInputEl.value = '';
      searchInputEl.focus();
    }
    render();
  });

  // Ordenação
  sortSelectEl?.addEventListener('change', (event) => {
    state.sortBy = event.target.value || 'featured';
    render();
  });

  // Limpar filtros (barra superior e estado vazio)
  resetFiltersBtnEl?.addEventListener('click', resetFilters);

  productsGridEl?.addEventListener('click', (event) => {
    const resetBtn = event.target.closest('[data-reset-filters]');
    if (resetBtn) {
      resetFilters();
      return;
    }

    const detailsBtn = event.target.closest('[data-open-product]');
    if (detailsBtn) {
      const productId = detailsBtn.getAttribute('data-open-product');
      openProductModal(productId, detailsBtn);
    }
  });

  // Links rápidos de categoria no rodapé
  footerCategoriesListEl?.addEventListener('click', (event) => {
    const link = event.target.closest('[data-footer-category]');
    if (!link) return;
    const catId = link.getAttribute('data-footer-category') || 'todos';
    state.category = catId;
    render();
  });

  // Gatilhos de modais legais
  document.addEventListener('click', (event) => {
    const legalBtn = event.target.closest('[data-open-legal]');
    if (!legalBtn) return;
    const docKey = legalBtn.getAttribute('data-open-legal') || 'terms';
    openLegalModal(docKey, legalBtn);
  });

  // Fechamento de modais (botão X e clique no backdrop)
  productModalCloseEl?.addEventListener('click', () => closeModal(productModalEl));
  legalModalCloseEl?.addEventListener('click', () => closeModal(legalModalEl));

  productModalEl?.addEventListener('click', (event) => {
    if (event.target === productModalEl) closeModal(productModalEl);
  });

  legalModalEl?.addEventListener('click', (event) => {
    if (event.target === legalModalEl) closeModal(legalModalEl);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (productModalEl && !productModalEl.hidden) {
      closeModal(productModalEl);
    } else if (legalModalEl && !legalModalEl.hidden) {
      closeModal(legalModalEl);
    }
  });

  render();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLojaApp);
  } else {
    initLojaApp();
  }
}
