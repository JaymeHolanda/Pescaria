# Loja Hora da Maré — Como Adicionar Novos Produtos

Guia rápido para cadastrar, atualizar ou remover produtos de afiliado na vitrine oficial **`loja.horadamare.com.br`** (branch `loja`).

---

## Em 3 passos rápidos

### Passo 1 — Salvar a foto do produto
1. Salve a imagem do produto dentro da pasta:
   ```text
   src/loja/assets/
   ```
2. Formatos recomendados: **`.webp`**, **`.jpg`**, **`.png`** ou **`.svg`**.
3. Use nomes curtos, em letras minúsculas, sem espaços e sem acentos. Exemplo:
   ```text
   src/loja/assets/vara-marine-420.webp
   ```
4. Dica de performance: fotos com largura entre **800px e 1200px** (proporção aproximada `4:3` ou `16:11`) carregam muito rápido no celular e ficam bem enquadradas nos cards.

---

### Passo 2 — Adicionar o produto em `src/loja/products-data.js`
1. Abra o arquivo **`src/loja/products-data.js`**.
2. Localize o array `LOJA_PRODUCTS` e adicione um novo bloco seguindo este modelo:

```js
{
  id: 'vara-marine-420',
  title: 'Vara de Pesca de Praia Carbono 4,20m',
  description: 'Ação rápida e ótima sensibilidade na ponteira para arremessos longos na beira da praia.',
  category: 'varas-molinetes',
  image: './assets/loja/vara-marine-420.webp',
  affiliateUrl: 'https://www.amazon.com.br/dp/SEU-LINK-DE-AFILIADO',
  store: 'Amazon',
  badge: 'Mais Indicado',
  priceHint: 'A partir de R$ 399',
  featured: true,
  addedAt: '2026-11-26'
}
```

#### Campos explicados
- **`id`**: identificador único (sem espaços nem acentos).
- **`title`**: nome do produto exibido no card.
- **`description`**: resumo curto (1 a 2 frases) explicando por que o equipamento vale a pena.
- **`category`**: use um dos IDs cadastrados em `LOJA_CATEGORIES` no próprio arquivo:
  - `'varas-molinetes'` — Varas & Molinetes
  - `'linhas-lideres'` — Linhas & Líderes
  - `'anzois-chumbadas'` — Anzóis & Chumbadas
  - `'iscas-acessorios'` — Iscas & Acessórios
  - `'vestuario-uv'` — Vestuário & Proteção UV
- **`image`**: sempre comece com `./assets/loja/` seguido do nome exato do arquivo salvo no Passo 1 (o build copia automaticamente tudo de `src/loja/assets/` para `dist/assets/loja/`).
- **`affiliateUrl`**: link completo começando com `https://` (Amazon, Mercado Livre, Shopee, AliExpress, Magalu, Decathlon, etc.).
- **`store`**: nome da loja parceira (se ficar vazio, o sistema tenta identificar automaticamente pela URL).
- **`badge`**: selo opcional no topo do card (ex.: `'Mais Indicado'`, `'Custo-Benefício'`, `'Novo'`). Pode ficar `''`.
- **`priceHint`**: referência opcional de preço (ex.: `'Faixa de R$ 180'`). Pode ficar `''` se não quiser exibir preço fixo.
- **`featured`**: `true` para aparecer primeiro na ordenação "Destaques"; `false` para ordem normal.
- **`addedAt`**: data no formato `AAAA-MM-DD` (usada na ordenação "Mais recentes").

---

### Passo 3 — Compilar e testar localmente
No terminal, na raiz do projeto, execute:

```bash
npm run build
npm test
```

Para abrir a loja no navegador local e conferir o visual antes de publicar:

```bash
npm run dev
```
Depois acesse **`http://localhost:4173`**.

---

## Como o subdomínio `loja.horadamare.com.br` consome a pasta `dist/`

Quando você roda `npm run build` (`scripts/build-loja.mjs`), o projeto monta a pasta **`dist/`** 100% pronta e autocontida para o subdomínio:

```text
dist/
├── index.html          # Página principal com cache-busting (?v=<hash>)
├── loja.css            # Estilos da vitrine (identidade visual Hora da Maré)
├── loja.js             # Bundle JS minificado com catálogo, filtros e modais
├── .htaccess           # Compressão gzip, cache de assets, segurança e fallback
├── robots.txt          # Libera indexação em https://loja.horadamare.com.br/
├── sitemap.xml         # Sitemap oficial do subdomínio
└── assets/
    └── loja/           # Todas as fotos copiadas de src/loja/assets/
```

### Publicação na Hostinger
- **Upload manual (FTP / Gerenciador de Arquivos):** envie o conteúdo da pasta `dist/` para a pasta raiz do subdomínio `loja.horadamare.com.br` (normalmente `public_html/loja/`).
- **Deploy automático (GitHub Actions):** o workflow `.github/workflows/deploy-loja.yml` já está pronto para a branch `loja`. Quando quiser ativar, basta cadastrar os secrets abaixo em **Settings → Secrets and variables → Actions** no GitHub:
  - `HOSTINGER_LOJA_FTP_SERVER` *(opcional se já usar `HOSTINGER_FTP_SERVER`)*
  - `HOSTINGER_LOJA_FTP_USERNAME`
  - `HOSTINGER_LOJA_FTP_PASSWORD`
  - `HOSTINGER_LOJA_FTP_SERVER_DIR` *(ex.: `./public_html/loja/` ou `./` caso o usuário FTP já aponte direto para a pasta do subdomínio)*

---

## Dicas rápidas do dia a dia
- **Remover um produto:** basta apagar o bloco dele em `LOJA_PRODUCTS` (e opcionalmente a imagem em `src/loja/assets/`), depois rodar `npm run build` e `npm test`.
- **Trocar apenas a foto de um produto:** substitua o arquivo em `src/loja/assets/` e rode `npm run build`.
- **Atualizar um link de afiliado:** edite `affiliateUrl` em `src/loja/products-data.js`, rode `npm run build` e `npm test` (os testes garantem automaticamente que todos os links são válidos e seguros).
