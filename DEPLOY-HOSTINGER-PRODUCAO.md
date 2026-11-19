# 🚀 Checklist de Migração: Desenvolvimento ➔ Produção (Hostinger)
**Projeto:** Maré Certa (`horadamare.com.br`)  
**Data de Criação:** 05/11/2026  
**Status Atual:** Em Desenvolvimento Local / Staging  

Este documento reúne todas as etapas práticas necessárias para colocar o **Maré Certa** no ar em produção assim que a contratação da Hostinger for concluída.

---

## 📌 Índice das Fases
1. [Domínio, DNS & Certificado SSL](#1-domínio-dns--certificado-ssl)
2. [E-mails Corporativos & Configuração SMTP](#2-e-mails-corporativos--configuração-smtp)
3. [Deploy do Backend Node.js](#3-deploy-do-backend-nodejs)
4. [Mercado Pago: Troca de Teste para Produção](#4-mercado-pago-troca-de-teste-para-produção)
5. [Firebase: Domínios Autorizados & Regras](#5-firebase-domínios-autorizados--regras)
6. [AWS S3 & Armazenamento de Imagens](#6-aws-s3--armazenamento-de-imagens)
7. [Google AdSense & Conformidade](#7-google-adsense--conformidade)
8. [PWA & Validação em Celulares Reais](#8-pwa--validação-em-celulares-reais)
9. [Segurança & 2FA das Contas Administrativas](#9-segurança--2fa-das-contas-administrativas)

---

## 1. Domínio, DNS & Certificado SSL
- [ ] **Apontamento de DNS:**
  - Se comprou no Registro.br: apontar os servidores DNS (Nameservers) para a Hostinger (`ns1.dns-parking.com`, `ns2.dns-parking.com` ou os indicados no seu painel hPanel).
  - Configurar entradas A (`@` ➔ IP da Hostinger) e CNAME (`www` ➔ `horadamare.com.br`).
- [ ] **Ativação de SSL (HTTPS):**
  - No hPanel da Hostinger, ativar o certificado SSL gratuito (Let's Encrypt).
  - Ativar a opção **"Forçar HTTPS"** para redirecionar automaticamente todo o tráfego inseguro.

---

## 2. E-mails Corporativos & Configuração SMTP
- [ ] **Criar Contas no hPanel:**
  - `contato@horadamare.com.br` (atendimento geral e parcerias)
  - `suporte@horadamare.com.br` (dúvidas dos pescadores e Clube PRO)
  - `financeiro@horadamare.com.br` (gestão de pagamentos e estornos)
- [ ] **Credenciais SMTP para o Backend / Envio Automático:**
  - **Servidor SMTP:** `smtp.hostinger.com`
  - **Porta:** `465` (SSL) ou `587` (TLS)
  - **Usuário:** `contato@horadamare.com.br`
  - **Senha:** Gerar senha forte exclusiva no painel
- [ ] **Configuração SPF, DKIM e DMARC:**
  - No painel da Hostinger, clicar em "Configurar registros de e-mail recomendados" para garantir que os e-mails não caiam na caixa de spam do Gmail/Outlook.

---

## 3. Deploy do Backend Node.js
O backend responsável pelos pagamentos do Mercado Pago e validação de assinantes fica na pasta `backend-hostinger/`.

- [ ] **Subir os arquivos na Hostinger:**
  - Subir a pasta `backend-hostinger/` com `server.js`, `package.json` e dependências.
- [ ] **Instalar Dependências:**
  - Executar via SSH ou terminal do hPanel:
    ```bash
    npm install --production
    ```
- [ ] **Gerenciador de Processos (PM2):**
  - Rodar o backend de forma contínua com reinicialização automática em caso de falha:
    ```bash
    npm install -g pm2
    pm2 start server.js --name "marecerta-api"
    pm2 save
    pm2 startup
    ```
- [ ] **Configurar Rota / Proxy Reverso:**
  - Configurar para que requisições para `https://horadamare.com.br/api/...` sejam encaminhadas internamente para a porta do Node.js (ex: `localhost:3000`).

---

## 4. Mercado Pago: Troca de Teste para Produção
- [ ] **Gerar Credenciais de Produção:**
  - Entrar no portal de desenvolvedores do Mercado Pago.
  - Copiar o **Access Token de Produção** (iniciado por `APP_USR-...`) e substituir o token de teste (`TEST-...`).
- [ ] **Configurar o Webhook de Notificação:**
  - No painel do Mercado Pago, cadastrar a URL pública oficial:
    `https://horadamare.com.br/api/mercadopago/webhook`
  - Eventos a escutar: `Pagamentos` (`payment`), `Assinaturas / Pré-aprovações` (`subscription_preapproval`).
- [ ] **Links Oficiais de Pagamento do Clube PRO:**
  - Atualizar os links de checkout do botão PRO com os valores reais:
    - Plano Mensal: R$ 9,99/mês
    - Plano Anual: R$ 99,90/ano (R$ 8,33/mês)
- [ ] **Teste de Fogo com PIX Real:**
  - Fazer uma transação real de R$ 1,00 para certificar que o Webhook recebe a confirmação e libera a conta no Firebase sem intervenção manual.

---

## 5. Firebase: Domínios Autorizados & Regras
- [ ] **Autorizar Domínio de Produção:**
  - Ir em **Firebase Console** ➔ **Authentication** ➔ **Settings** ➔ **Authorized Domains**.
  - Adicionar `horadamare.com.br` e `www.horadamare.com.br`.
  - *(Sem isso, o botão "Entrar com Google" apresentará erro 403 / unapproved domain em produção).*
- [ ] **Regras de Segurança:**
  - Revisar as regras do **Firebase Realtime Database** e **Firestore** para garantir que apenas o backend autenticado e os usuários donos de suas contas consigam alterar os dados.

---

## 6. AWS S3 & Armazenamento de Imagens
- [ ] **CORS do Bucket S3:**
  - Atualizar a política de CORS do bucket AWS S3 para permitir a origem oficial de produção:
    ```json
    [
      {
        "AllowedHeaders": ["*"],
        "AllowedMethods": ["GET", "PUT", "POST"],
        "AllowedOrigins": ["https://horadamare.com.br", "https://www.horadamare.com.br"],
        "ExposeHeaders": []
      }
    ]
    ```
- [ ] **Testar Upload Real:**
  - Fazer upload de uma foto de perfil e um relato de captura direto pelo celular para validar a compressão WebP e o salvamento na nuvem.

---

## 7. Google AdSense & Conformidade
- [ ] **Arquivo `ads.txt`:**
  - Garantir que o arquivo `https://horadamare.com.br/ads.txt` responda com status 200 contendo a linha fornecida pelo Google AdSense:
    `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`
- [ ] **Enviar para Revisão:**
  - Cadastrar o domínio `horadamare.com.br` no painel do Google AdSense e solicitar a aprovação de site.
  - Conferir se os modais de **Termos de Uso**, **Política de Privacidade (LGPD)** e o **Banner de Cookies** estão carregando corretamente no rodapé.

---

## 8. PWA & Validação em Celulares Reais
- [ ] **Auditoria Lighthouse / PWA:**
  - Rodar o Lighthouse no Chrome para validar que o score de PWA está 100%.
  - Conferir se o arquivo `manifest.webmanifest` e os ícones de 192px e 512px carregam com HTTPS.
- [ ] **Teste de Instalação:**
  - **Android:** Testar o prompt automático de instalação na tela inicial.
  - **iOS (Safari):** Testar o guia de "Adicionar à Tela de Início" pelo botão de compartilhar.
  - **Modo Offline:** Desligar o Wi-Fi e dados móveis do celular e abrir o app para confirmar o funcionamento pelo Service Worker.

---

## 9. Segurança & 2FA das Contas Administrativas
- [ ] **Ativar 2FA em Todas as Contas do Dono:**
  - [ ] E-mail de administração (Google / Hostinger Webmail)
  - [ ] Painel hPanel da Hostinger
  - [ ] Conta do Mercado Pago
  - [ ] Conta do Firebase / Google Cloud
  - [ ] Conta do GitHub
  - [ ] Conta da AWS
- [ ] **Salvar Códigos de Backup (Recovery Codes):**
  - Armazenar os códigos de recuperação em um local seguro ou impresso.

---

💡 *Assim que você contratar a Hostinger, nós seguiremos este checklist passo a passo juntos até o Maré Certa estar 100% no ar e faturando com o Clube PRO!*
