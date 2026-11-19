# Guia de Configuração · Cloudflare R2 (Maré Certa)

Este guia orienta o passo a passo completo para criar o bucket no **Cloudflare R2**, gerar as chaves compatíveis com S3 e configurar o `.env` do Maré Certa.

---

### Vantagens do R2 vs. AWS S3 no Maré Certa
* **Zero Egress Fee:** Tráfego de saída (download das fotos pelos pescadores no feed) é **100% gratuito e ilimitado**.
* **Free Tier Vitalício:** 10 GB de armazenamento, 10 milhões de requisições de leitura e 1 milhão de gravações por mês sem custo.
* **Segurança Nativa:** Proteção anti-DDoS ilimitada, WAF e CDN Edge nos servidores de São Paulo e Rio de Janeiro.

---

### Passo 1: Acessar a Cloudflare e Ativar o R2
1. Acesse o painel da Cloudflare: [dash.cloudflare.com](https://dash.cloudflare.com/)
2. No menu lateral esquerdo, clique em **Armazenamento e banco de dados** > **R2** (ou diretamente no ícone **R2**).
3. Se for seu primeiro acesso ao R2, clique em **Purchase R2 Plan** / **Enable R2** (O plano é gratuito; pode ser solicitada validação de cartão para proteção contra bots, cobrando US$ 0.00).

---

### Passo 2: Criar o Bucket
1. Na tela do R2, clique no botão azul **"Criar bucket"** (Create bucket).
2. **Nome do bucket:** escolha um nome único e em minúsculas (exemplo: `marecerta-fotos` ou `pescaimages-r2`).
3. **Dica de local (Location Hint):** Pode deixar em **Automático** (a Cloudflare aloca próximo do tráfego do Brasil).
4. Clique em **"Criar bucket"**.

---

### Passo 3: Gerar as Credenciais de API S3
1. Volte na página principal do **R2** (menu lateral esquerdo > R2).
2. No lado superior direito da tela, clique em **"Gerenciar tokens de API do R2"** (Manage R2 API Tokens).
3. Clique no botão azul **"Criar token de API"** (Create API token).
4. Preencha as opções:
   - **Nome do token:** `MareCerta-App`
   - **Permissões:** Selecione **Leitura e gravação de objetos** (Object Read & Write) ou **Administrador**.
   - **Aplicar a buckets:** Selecione o bucket que você criou ou deixe em *Todos os buckets*.
   - **TTL:** Deixe sem expiração (Forever).
5. Clique em **"Criar token de API"** no final da tela.
6. ⚠️ **IMPORTANTE:** Copie e guarde os 3 dados que vão aparecer:
   - **ID da chave de acesso** (`Access Key ID`)
   - **Chave de acesso secreta** (`Secret Access Key`) — *só aparece uma vez!*
   - **Ponto de extremidade da API S3 para o R2** (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`)

---

### Passo 4: Habilitar o Acesso Público às Imagens
Para que as fotos de perfil e capturas apareçam no navegador sem bloqueio:
1. Abra o bucket que você criou.
2. Acesse a aba **"Configurações"** (Settings).
3. Role até a seção **"Acesso público"** (Public access):
   - **Opção Imediata (Para testar agora): Subdomínio R2.dev:**
     - Clique em **"Permitir acesso"** (Allow access) no item *Subdomínio R2.dev*.
     - Digite a palavra de confirmação solicitada.
     - A Cloudflare fornecerá uma URL pública gratuita (exemplo: `https://pub-xxxxxxxx.r2.dev`).
   - **Opção Produção (Quando o domínio horadamare.com.br estiver na Cloudflare):**
     - Clique em **"Conectar domínio"** (Connect domain).
     - Digite: `fotos.horadamare.com.br` ou `img.horadamare.com.br`.
     - O SSL e o apontamento DNS são criados automaticamente em segundos!

---

### Passo 5: Configurar o arquivo `.env` do Maré Certa
Substitua os dados no seu arquivo `.env` na raiz do projeto (e na Hostinger em produção):

```env
# Configurações do Cloudflare R2 (Compatível com S3)
AWS_ACCESS_KEY_ID=seu_access_key_id_do_r2
AWS_SECRET_ACCESS_KEY=sua_secret_access_key_do_r2
AWS_REGION=auto
S3_BUCKET=nome_do_seu_bucket_r2
S3_ENDPOINT=https://<SUA_ACCOUNT_ID>.r2.cloudflarestorage.com
S3_PUBLIC_DOMAIN=https://pub-xxxxxxxx.r2.dev
```

*Pronto! Nosso backend Node.js (`s3-uploader.js`) e Hostinger PHP (`upload_s3.php` e `delete_s3.php`) já estão 100% preparados e comutados para operar com o Cloudflare R2.*
