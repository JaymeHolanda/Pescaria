import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  escapeHtml,
  renderCategoryPills,
  renderProductCard,
  renderProductModalContent,
  renderProductsGrid,
  renderResultsSummary
} from '../src/loja/loja-view.js';

test('escapeHtml bloqueia tags <script>, aspas e atributos maliciosos', () => {
  const payload = `<script>alert("xss")</script><img src=x onerror='steal()'>`;
  const escaped = escapeHtml(payload);

  assert.equal(escaped.includes('<script>'), false);
  assert.equal(escaped.includes('<img'), false);
  assert.match(escaped, /&lt;script&gt;/);
  assert.match(escaped, /&quot;xss&quot;/);
  assert.match(escaped, /&#39;steal\(\)&#39;/);
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('renderProductCard renderiza atributos de afiliado seguros, imagem, título e loja parceira', () => {
  const html = renderProductCard({
    id: 'vara-surf-420',
    title: 'Vara de Surfcasting 4,20m <Carbono>',
    description: 'Ideal para arremessos longos na praia.',
    category: 'varas-molinetes',
    image: './assets/loja/vara-surfcasting.svg',
    affiliateUrl: 'https://www.amazon.com.br/dp/B0EXAMPLE',
    store: 'Amazon',
    badge: 'Mais Indicado',
    priceHint: 'A partir de R$ 349'
  });

  assert.match(html, /rel="noopener noreferrer sponsored nofollow"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /src="\.\/assets\/loja\/vara-surfcasting\.svg"/);
  assert.match(html, /Vara de Surfcasting 4,20m &lt;Carbono&gt;/);
  assert.match(html, /Amazon/);
  assert.match(html, /Mais Indicado/);
  assert.match(html, /A partir de R\$ 349/);
  assert.match(html, /data-open-product="vara-surf-420"/);
});

test('renderProductCard neutraliza affiliateUrl malicioso (javascript:)', () => {
  const html = renderProductCard({
    id: 'item-malicioso',
    title: 'Item Suspeito',
    description: 'Teste de segurança',
    image: 'javascript:alert(1)',
    affiliateUrl: 'javascript:alert(1)',
    store: 'Loja Teste'
  });

  assert.equal(html.includes('javascript:'), false);
  assert.match(html, /Oferta indisponível/);
});

test('renderProductsGrid exibe estado vazio amigável quando a lista está vazia', () => {
  const emptyHtml = renderProductsGrid([]);
  assert.match(emptyHtml, /loja-empty-state/);
  assert.match(emptyHtml, /Nenhum equipamento encontrado/);
  assert.match(emptyHtml, /data-reset-filters/);

  const populatedHtml = renderProductsGrid([
    {
      id: 'molinete-6000',
      title: 'Molinete Long Cast 6000',
      description: 'Carretel cônico para praia.',
      image: './assets/loja/molinete-longcast.svg',
      affiliateUrl: 'https://www.mercadolivre.com.br/p/MLB12345'
    }
  ]);
  assert.match(populatedHtml, /Molinete Long Cast 6000/);
  assert.match(populatedHtml, /Mercado Livre/);
});

test('renderCategoryPills renderiza Todos + categorias com contagens e estado ativo', () => {
  const html = renderCategoryPills(
    [
      { id: 'varas-molinetes', label: 'Varas & Molinetes', icon: '🎣' },
      { id: 'linhas-lideres', label: 'Linhas & Líderes', icon: '🧵' }
    ],
    { todos: 6, 'varas-molinetes': 2, 'linhas-lideres': 1 },
    'varas-molinetes'
  );

  assert.match(html, /data-category="todos"/);
  assert.match(html, /data-category="varas-molinetes"/);
  assert.match(html, /aria-selected="true"[\s\S]*data-category="varas-molinetes"/);
  assert.match(html, /Varas &amp; Molinetes/);
});

test('renderProductModalContent e renderResultsSummary funcionam corretamente', () => {
  const modalHtml = renderProductModalContent({
    id: 'camisa-uv',
    title: 'Camisa de Pesca UV50+',
    description: 'Proteção solar para longas jornadas na praia.',
    image: './assets/loja/camisa-uv50.svg',
    affiliateUrl: 'https://shopee.com.br/product/123/456',
    badge: 'Proteção Solar'
  });

  assert.match(modalHtml, /Shopee/);
  assert.match(modalHtml, /rel="noopener noreferrer sponsored nofollow"/);
  assert.match(modalHtml, /target="_blank"/);

  assert.equal(
    renderResultsSummary(6, 6, 'Todos', ''),
    'Mostrando 6 de 6 equipamentos.'
  );
  assert.equal(
    renderResultsSummary(1, 6, 'Varas & Molinetes', 'surf'),
    'Mostrando 1 de 6 equipamento em Varas & Molinetes para "surf".'
  );
  assert.equal(
    renderResultsSummary(0, 6, 'Todos', 'inexistente'),
    'Nenhum equipamento encontrado para "inexistente".'
  );
});

test('src/loja/loja.html preserva identidade oficial do Hora da Maré e não possui login/senha/cadastro', () => {
  const html = readFileSync('src/loja/loja.html', 'utf8');

  // Identidade visual e estrutura obrigatória
  assert.match(html, /<title>Loja Oficial de Equipamentos de Pesca \| Hora da Maré<\/title>/);
  assert.match(html, /brand-logo-svg/);
  assert.match(html, /<footer class="site-footer">/);
  assert.match(html, /loja\.horadamare\.com\.br/);
  assert.match(html, /href="https:\/\/horadamare\.com\.br\/"/);
  assert.match(html, /href="\.\/loja\.css"/);
  assert.match(html, /src="\.\/loja\.js"/);
  assert.match(html, /id="lojaProductsGrid"/);
  assert.match(html, /id="productModal"/);
  assert.match(html, /id="legalModal"/);

  // Zero login, senha, cadastro ou checkout próprio
  assert.equal(/type=["']password["']/i.test(html), false, 'Não deve conter campo de senha');
  assert.equal(/mobileAccountBtn|authForm|loginForm|registerForm/i.test(html), false, 'Não deve conter controles de autenticação');
  assert.equal(/>(\s*)Entrar(\s*)</i.test(html), false, 'Não deve conter botão Entrar');
  assert.equal(/criar conta|fazer login|meu carrinho|finalizar compra/i.test(html), false, 'Não deve conter fluxo de conta ou carrinho próprio');
});
