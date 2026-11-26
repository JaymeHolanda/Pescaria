import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LOJA_SITE_CONFIG,
  LOJA_CATEGORIES,
  LOJA_PRODUCTS
} from '../src/loja/products-data.js';
import {
  normalizeAffiliateUrl,
  detectPartnerStore,
  validateProduct,
  filterProducts,
  sortProducts,
  getCategoryCounts,
  buildProductJsonLd
} from '../src/loja/loja-model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.resolve(__dirname, '../src/loja/assets');

describe('Loja Model · Segurança de URLs de Afiliado', () => {
  it('aceita URLs https:// e http:// válidas e normaliza espaços', () => {
    assert.equal(
      normalizeAffiliateUrl('  https://www.amazon.com.br/dp/B0EXAMPLE?tag=horadamare-20  '),
      'https://www.amazon.com.br/dp/B0EXAMPLE?tag=horadamare-20'
    );
    assert.equal(
      normalizeAffiliateUrl('http://mercadolivre.com.br/produto-teste'),
      'http://mercadolivre.com.br/produto-teste'
    );
  });

  it('bloqueia protocolos maliciosos e entradas inválidas', () => {
    const blockedUrls = [
      'javascript:alert(1)',
      '  JAVASCRIPT:alert(document.cookie)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'ftp://exemplo.com/arquivo',
      'https://exemplo.com/\nheader-injection',
      'nao-e-uma-url',
      '',
      '   ',
      null,
      undefined,
      12345
    ];

    for (const badUrl of blockedUrls) {
      assert.equal(
        normalizeAffiliateUrl(badUrl),
        '',
        `Deveria bloquear URL insegura/inválida: ${String(badUrl)}`
      );
    }
  });
});

describe('Loja Model · Detecção de Loja Parceira', () => {
  it('identifica automaticamente as principais lojas parceiras', () => {
    assert.equal(
      detectPartnerStore('https://produto.mercadolivre.com.br/MLB-12345'),
      'Mercado Livre'
    );
    assert.equal(detectPartnerStore('https://meli.la/2abcDEF'), 'Mercado Livre');
    assert.equal(detectPartnerStore('https://www.amazon.com.br/dp/B001'), 'Amazon');
    assert.equal(detectPartnerStore('https://amzn.to/3xyzABC'), 'Amazon');
    assert.equal(detectPartnerStore('https://shopee.com.br/item-pesca'), 'Shopee');
    assert.equal(detectPartnerStore('https://shope.ee/9abc123'), 'Shopee');
    assert.equal(detectPartnerStore('https://pt.aliexpress.com/item/100500.html'), 'AliExpress');
    assert.equal(
      detectPartnerStore('https://www.magazineluiza.com.br/vara-pesca/p/123'),
      'Magalu'
    );
    assert.equal(detectPartnerStore('https://www.decathlon.com.br/pesca'), 'Decathlon');
  });

  it('usa fallbackStore quando o domínio é desconhecido ou retorna Loja Parceira', () => {
    assert.equal(
      detectPartnerStore('https://www.lojadepescaespecial.com.br/vara', 'Pesca Brasil'),
      'Pesca Brasil'
    );
    assert.equal(
      detectPartnerStore('https://www.lojadepescaespecial.com.br/vara'),
      'Loja Parceira'
    );
    assert.equal(detectPartnerStore('javascript:alert(1)', 'Parceiro Local'), 'Parceiro Local');
    assert.equal(detectPartnerStore(''), 'Loja Parceira');
  });
});

describe('Loja Model · Validação de Produto', () => {
  it('aprova produto válido e rejeita campos obrigatórios ausentes ou inseguros', () => {
    const validResult = validateProduct({
      id: 'item-1',
      title: 'Vara Surfcasting 4,20m',
      image: './assets/loja/vara-surfcasting.svg',
      affiliateUrl: 'https://www.amazon.com.br/dp/B001'
    });
    assert.equal(validResult.valid, true);
    assert.deepEqual(validResult.errors, []);

    const xssResult = validateProduct({
      id: 'item-xss',
      title: 'Oferta Maliciosa',
      image: 'javascript:alert(1)',
      affiliateUrl: 'javascript:alert(1)'
    });
    assert.equal(xssResult.valid, false);
    assert.ok(xssResult.errors.length >= 2);

    const emptyResult = validateProduct({});
    assert.equal(emptyResult.valid, false);
    assert.equal(emptyResult.errors.length, 4);

    const nullResult = validateProduct(null);
    assert.equal(nullResult.valid, false);
  });
});

describe('Loja Model · Filtro, Ordenação e Contagem por Categoria', () => {
  const sampleProducts = [
    {
      id: 'p1',
      title: 'Anzóis Maruseigo Aço Carbono',
      description: 'Proteção contra corrosão no mar',
      category: 'anzois-chumbadas',
      image: './assets/loja/kit-anzois-chumbadas.svg',
      affiliateUrl: 'https://www.mercadolivre.com.br/p1',
      store: 'Mercado Livre',
      badge: 'Custo-Benefício',
      featured: false,
      addedAt: '2026-04-10'
    },
    {
      id: 'p2',
      title: 'Vara Surfcasting Carbono',
      description: 'Arremessos longos na praia',
      category: 'varas-molinetes',
      image: './assets/loja/vara-surfcasting.svg',
      affiliateUrl: 'https://www.amazon.com.br/p2',
      store: 'Amazon',
      badge: 'Mais Indicado',
      featured: true,
      addedAt: '2026-04-12'
    },
    {
      id: 'p3',
      title: 'Camisa UV50+ Capuz',
      description: 'Secagem rápida sob sol intenso',
      category: 'vestuario-uv',
      image: './assets/loja/camisa-uv50.svg',
      affiliateUrl: 'https://shopee.com.br/p3',
      store: 'Shopee',
      badge: 'Proteção Solar',
      featured: true,
      addedAt: '2026-04-18'
    }
  ];

  it('filtra por categoria, loja e busca ignorando acentos e maiúsculas', () => {
    assert.equal(filterProducts(sampleProducts).length, 3);
    assert.equal(filterProducts(sampleProducts, { category: 'varas-molinetes' }).length, 1);

    // Busca sem acento encontra "Anzóis" e "Proteção"
    const byAccentlessTitle = filterProducts(sampleProducts, { query: 'anzois aco' });
    assert.deepEqual(
      byAccentlessTitle.map((p) => p.id),
      ['p1']
    );

    const byAccentlessDesc = filterProducts(sampleProducts, { query: 'PROTECAO' });
    assert.deepEqual(
      byAccentlessDesc.map((p) => p.id),
      ['p1', 'p3']
    );

    const byBadge = filterProducts(sampleProducts, { query: 'custo-beneficio' });
    assert.deepEqual(
      byBadge.map((p) => p.id),
      ['p1']
    );

    const byStore = filterProducts(sampleProducts, { store: 'amazon' });
    assert.deepEqual(
      byStore.map((p) => p.id),
      ['p2']
    );

    const combined = filterProducts(sampleProducts, {
      category: 'vestuario-uv',
      store: 'Shopee',
      query: 'rapida'
    });
    assert.deepEqual(
      combined.map((p) => p.id),
      ['p3']
    );
  });

  it('ordena por featured, recent e title (A-Z pt-BR) sem mutar o array original', () => {
    const originalOrder = sampleProducts.map((p) => p.id);

    const byFeatured = sortProducts(sampleProducts, 'featured');
    assert.deepEqual(
      byFeatured.map((p) => p.id),
      ['p3', 'p2', 'p1']
    );

    const byRecent = sortProducts(sampleProducts, 'recent');
    assert.deepEqual(
      byRecent.map((p) => p.id),
      ['p3', 'p2', 'p1']
    );

    const byTitle = sortProducts(sampleProducts, 'title');
    assert.deepEqual(
      byTitle.map((p) => p.id),
      ['p1', 'p3', 'p2']
    );

    assert.deepEqual(
      sampleProducts.map((p) => p.id),
      originalOrder
    );
  });

  it('calcula getCategoryCounts incluindo categorias vazias', () => {
    const counts = getCategoryCounts(sampleProducts, LOJA_CATEGORIES);
    assert.equal(counts.todos, 3);
    assert.equal(counts['varas-molinetes'], 1);
    assert.equal(counts['anzois-chumbadas'], 1);
    assert.equal(counts['vestuario-uv'], 1);
    assert.equal(counts['linhas-lideres'], 0);
    assert.equal(counts['iscas-acessorios'], 0);
  });
});

describe('Loja Model · JSON-LD Schema.org', () => {
  it('gera CollectionPage com ItemList de Product/Offer e ignora links inseguros', () => {
    const mixedProducts = [
      ...LOJA_PRODUCTS.slice(0, 2),
      {
        id: 'malicioso',
        title: 'Produto Inválido',
        description: 'Tentativa de injeção',
        category: 'varas-molinetes',
        image: './assets/loja/vara-surfcasting.svg',
        affiliateUrl: 'javascript:alert(1)'
      }
    ];

    const jsonLd = buildProductJsonLd(mixedProducts, LOJA_SITE_CONFIG);
    assert.equal(jsonLd['@context'], 'https://schema.org');
    assert.equal(jsonLd['@type'], 'CollectionPage');
    assert.equal(jsonLd.url, LOJA_SITE_CONFIG.siteUrl);
    assert.equal(jsonLd.mainEntity['@type'], 'ItemList');
    assert.equal(jsonLd.mainEntity.numberOfItems, 2);
    assert.equal(jsonLd.mainEntity.itemListElement.length, 2);

    const first = jsonLd.mainEntity.itemListElement[0];
    assert.equal(first['@type'], 'ListItem');
    assert.equal(first.position, 1);
    assert.equal(first.item['@type'], 'Product');
    assert.equal(first.item.offers['@type'], 'Offer');
    assert.ok(first.item.offers.url.startsWith('https://'));
    assert.ok(first.item.image.startsWith('https://loja.horadamare.com.br/assets/loja/'));
  });
});

describe('Catálogo Inicial (products-data.js) · Integridade Completa', () => {
  it('expõe LOJA_SITE_CONFIG completo para loja.horadamare.com.br', () => {
    assert.equal(LOJA_SITE_CONFIG.brandName, 'Hora da Maré');
    assert.equal(LOJA_SITE_CONFIG.subdomain, 'loja.horadamare.com.br');
    assert.equal(LOJA_SITE_CONFIG.siteUrl, 'https://loja.horadamare.com.br/');
    assert.equal(LOJA_SITE_CONFIG.mainSiteUrl, 'https://horadamare.com.br/');
    assert.equal(LOJA_SITE_CONFIG.whatsappUrl, 'https://wa.me/5583988841996');
    assert.equal(LOJA_SITE_CONFIG.contactPhone, '(83) 9 8884-1996');
    assert.equal(LOJA_SITE_CONFIG.contactEmail, 'privacidade@horadamare.com.br');
  });

  it('define LOJA_CATEGORIES sem a pseudo-categoria "todos"', () => {
    assert.ok(Array.isArray(LOJA_CATEGORIES));
    assert.ok(LOJA_CATEGORIES.length >= 5);
    assert.equal(
      LOJA_CATEGORIES.some((cat) => cat.id === 'todos'),
      false
    );
    for (const cat of LOJA_CATEGORIES) {
      assert.ok(cat.id && cat.label && cat.icon);
    }
  });

  it('valida 100% dos produtos iniciais, categorias, IDs únicos e existência dos SVGs', () => {
    assert.equal(LOJA_PRODUCTS.length, 6);
    const validCategoryIds = new Set(LOJA_CATEGORIES.map((c) => c.id));
    const seenIds = new Set();

    for (const product of LOJA_PRODUCTS) {
      const check = validateProduct(product);
      assert.equal(
        check.valid,
        true,
        `Produto "${product.id}" inválido: ${check.errors.join('; ')}`
      );
      assert.equal(seenIds.has(product.id), false, `ID duplicado: ${product.id}`);
      seenIds.add(product.id);

      assert.equal(
        validCategoryIds.has(product.category),
        true,
        `Categoria desconhecida "${product.category}" no produto "${product.id}"`
      );
      assert.ok(
        product.image.startsWith('./assets/loja/'),
        `Imagem de "${product.id}" deve usar caminho relativo ./assets/loja/`
      );

      const assetFile = path.join(ASSETS_DIR, path.basename(product.image));
      assert.equal(
        fs.existsSync(assetFile),
        true,
        `Arquivo de asset não encontrado em src/loja/assets/: ${assetFile}`
      );
    }
  });
});
