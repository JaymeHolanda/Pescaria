/**
 * ============================================================================
 * CATÁLOGO DE PRODUTOS DE AFILIADOS · HORA DA MARÉ (loja.horadamare.com.br)
 * ============================================================================
 *
 * COMO ADICIONAR UM NOVO PRODUTO EM SEGUNDOS:
 * ----------------------------------------------------------------------------
 * 1. Salve a foto do produto (`.jpg`, `.png`, `.webp` ou `.svg`) na pasta:
 *      src/loja/assets/
 *    Exemplo: src/loja/assets/vara-albatroz-420.jpg
 *
 * 2. Copie um bloco de produto abaixo dentro de `LOJA_PRODUCTS` e preencha:
 *    - id:           identificador único sem espaços (ex: 'vara-albatroz-420')
 *    - title:        nome claro do equipamento
 *    - description:  resumo direto explicando por que vale a pena na pesca costeira
 *    - category:     um dos IDs definidos em `LOJA_CATEGORIES` abaixo
 *    - image:        caminho relativo './assets/loja/nome-do-arquivo.jpg'
 *                    (o build copia automaticamente `src/loja/assets/` -> `dist/assets/loja/`)
 *    - affiliateUrl: link completo `https://...` da loja parceira (Amazon, Mercado Livre, Shopee etc.)
 *    - store:        opcional — se vazio, o sistema detecta automaticamente pela URL
 *    - badge:        opcional — selo curto no card (ex: 'Mais Indicado', 'Custo-Benefício')
 *    - priceHint:    opcional — referência de faixa (ex: 'A partir de R$ 289' ou '' para ocultar)
 *    - featured:     true para aparecer primeiro na ordenação 'Destaques'
 *    - addedAt:      data no formato 'AAAA-MM-DD' (usada na ordenação 'Mais recentes')
 *
 * 3. Rode `npm run build` e `npm test` para atualizar `dist/` e validar tudo.
 * ============================================================================
 */

export const LOJA_SITE_CONFIG = {
  brandName: 'Hora da Maré',
  subdomain: 'loja.horadamare.com.br',
  siteUrl: 'https://loja.horadamare.com.br/',
  mainSiteUrl: 'https://horadamare.com.br/',
  whatsappUrl: 'https://wa.me/5583988841996',
  contactPhone: '(83) 9 8884-1996',
  contactEmail: 'privacidade@horadamare.com.br'
};

/**
 * Categorias exibidas nos filtros da vitrine.
 * Nota: a opção 'Todos' é gerenciada automaticamente pela interface e por `getCategoryCounts`.
 */
export const LOJA_CATEGORIES = [
  { id: 'varas-molinetes', label: 'Varas & Molinetes', icon: '🎣' },
  { id: 'linhas-lideres', label: 'Linhas & Líderes', icon: '🧵' },
  { id: 'anzois-chumbadas', label: 'Anzóis & Chumbadas', icon: '⚓' },
  { id: 'iscas-acessorios', label: 'Iscas & Acessórios', icon: '🎒' },
  { id: 'vestuario-uv', label: 'Vestuário UV', icon: '☀️' }
];

/**
 * Vitrine inicial de produtos recomendados para pesca costeira e surfcasting.
 * Troque `image` e `affiliateUrl` pelas fotos reais e seus links finais de afiliado quando desejar.
 */
export const LOJA_PRODUCTS = [
  {
    id: 'vara-surfcasting-carbono-420',
    title: 'Vara de Praia Surfcasting Carbono 4,20m (3 Partes)',
    description:
      'Blank leve em carbono de alta resposta com ponteira híbrida fluorescente para leitura fina de beliscadas e arremessos longos além da arrebentação (casting 100g–250g).',
    category: 'varas-molinetes',
    image: './assets/loja/vara-surfcasting.svg',
    affiliateUrl: 'https://www.mercadolivre.com.br/pesca-esportiva/vara-surfcasting-420',
    store: 'Mercado Livre',
    badge: 'Mais Indicado',
    priceHint: 'Faixa média · R$ 340 – R$ 480',
    featured: true,
    addedAt: '2026-04-18'
  },
  {
    id: 'molinete-longcast-6000-salgada',
    title: 'Molinete Long Cast 6000 Carretel Cônico Água Salgada',
    description:
      'Carretel raso de alumínio usinado para saída de linha sem atrito, rolamentos selados contra maresia e freio frontal progressivo ideal para pescarias na praia.',
    category: 'varas-molinetes',
    image: './assets/loja/molinete-longcast.svg',
    affiliateUrl: 'https://www.amazon.com.br/s?k=molinete+long+cast+6000+pesca+praia',
    store: 'Amazon',
    badge: 'Destaque Praia',
    priceHint: 'Faixa média · R$ 290 – R$ 430',
    featured: true,
    addedAt: '2026-04-17'
  },
  {
    id: 'linha-multifilamento-8x-300m',
    title: 'Linha Multifilamento 8X Trançada 300m (0,18mm)',
    description:
      'Fio ultrafino e macio com baixíssimo arrasto no vento lateral, excelente ganho de distância no arremesso e alta sensibilidade para fisgadas precisas.',
    category: 'linhas-lideres',
    image: './assets/loja/linha-multifilamento.svg',
    affiliateUrl: 'https://shopee.com.br/search?keyword=linha+multifilamento+8x+300m',
    store: 'Shopee',
    badge: 'Custo-Benefício',
    priceHint: 'Faixa média · R$ 65 – R$ 110',
    featured: true,
    addedAt: '2026-04-16'
  },
  {
    id: 'kit-anzois-maruseigo-chumbadas',
    title: 'Kit Terminal Surfcasting: Anzóis Maruseigo + Chumbadas',
    description:
      'Seleção pronta para montar chicotes de praia com anzóis em aço carbono anticorrosão, snaps com girador reforçado e chumbadas pirâmide/torpedo de 80g a 120g.',
    category: 'anzois-chumbadas',
    image: './assets/loja/kit-anzois-chumbadas.svg',
    affiliateUrl: 'https://www.mercadolivre.com.br/pesca-esportiva/kit-anzois-chumbadas-praia',
    store: 'Mercado Livre',
    badge: 'Kit Essencial',
    priceHint: 'Faixa média · R$ 55 – R$ 95',
    featured: false,
    addedAt: '2026-04-15'
  },
  {
    id: 'camisa-pesca-uv50-capuz',
    title: 'Camisa de Pesca Manga Longa com Capuz Proteção UV50+',
    description:
      'Tecido dry fit respirável de secagem rápida que bloqueia mais de 98% dos raios solares durante longas jornadas na areia sob sol forte e brisa salgada.',
    category: 'vestuario-uv',
    image: './assets/loja/camisa-uv50.svg',
    affiliateUrl: 'https://www.amazon.com.br/s?k=camisa+pesca+uv50+manga+longa+capuz',
    store: 'Amazon',
    badge: 'Proteção Solar',
    priceHint: 'Faixa média · R$ 79 – R$ 139',
    featured: false,
    addedAt: '2026-04-14'
  },
  {
    id: 'bolsa-tatica-impermeavel-pesca',
    title: 'Bolsa Tática Impermeável de Pesca com Estojos Organizadores',
    description:
      'Base rígida contra umidade da areia, tecido Oxford 600D resistente à maresia, bolsos laterais para alicate e compartimento amplo para estojos de chicotes e iscas.',
    category: 'iscas-acessorios',
    image: './assets/loja/bolsa-pesca.svg',
    affiliateUrl: 'https://www.decathlon.com.br/pesca/bolsas-e-estojos',
    store: 'Decathlon',
    badge: 'Organização',
    priceHint: 'Faixa média · R$ 160 – R$ 260',
    featured: false,
    addedAt: '2026-04-13'
  }
];
