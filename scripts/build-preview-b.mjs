import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { renderTournamentsMainView, renderCreateTournamentModal, renderSubmitCatchModal, renderAuditPhotoLightboxModal, renderUserTournamentSubmissions } from '../src/preview-b/tournaments-view.js';
import {
  SEO_COASTAL_LOCATIONS,
  PRESET_SPOTS,
  slugifyLocation,
  buildAdaptiveSeoMetadata,
  renderSeoCityDynamicBlocksHtml,
  renderSeoNationalSiloDirectoryHtml,
  generateAstronomicalTideDay
} from '../src/preview-b/model.js';

const buildTodayIso = new Date().toISOString().slice(0, 10);
const defaultSeoLocation = SEO_COASTAL_LOCATIONS.find(l => l.slug === 'joao-pessoa') || {
  slug: 'joao-pessoa',
  name: 'João Pessoa',
  admin1: 'Paraíba, PB',
  uf: 'PB',
  macroRegion: 'Nordeste',
  latitude: -7.115,
  longitude: -34.8631
};
const defaultTideDay = generateAstronomicalTideDay(buildTodayIso, defaultSeoLocation.latitude, defaultSeoLocation.longitude);
const defaultSeoMeta = buildAdaptiveSeoMetadata({
  location: defaultSeoLocation,
  events: defaultTideDay?.events || [],
  dateString: buildTodayIso,
  baseUrl: 'https://horadamare.com.br/'
});
const preRenderedSpotQuickBarHtml = PRESET_SPOTS.map((spot, idx) => {
  const active = idx === 0;
  const spotSlug = spot.slug || spot.id || slugifyLocation(spot.name, spot.admin1);
  return `<a href="?local=${encodeURIComponent(spotSlug)}" class="spot-pill ${active ? 'active' : ''}" data-spot-index="${idx}" aria-current="${active ? 'page' : 'false'}"><span class="spot-pin" aria-hidden="true">⚓</span><span>${spot.name}</span></a>`;
}).join('');

const read = path => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
const protectedFiles = ['src/preview-b/base-a.html', 'src/preview-b/base-b.html', 'dist/styles.css', 'src/ranking.js', 'src/marine-view.js'];
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const originals = new Map(protectedFiles.map(file => [file, hash(file)]));
const replace = (text, from, to) => { if (!text.includes(from)) throw new Error(`Trecho não encontrado: ${from.slice(0, 80)}`); return text.replace(from, to); };

const baseAHtml = read('src/preview-b/base-a.html');
const baseHtml = read('src/preview-b/base-b.html');
let html = baseHtml;

const brandLogoSvgHtml = `<svg class="brand-logo-svg" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle class="dial-ring" cx="22" cy="22" r="18" stroke="#4de1c1" stroke-width="2" stroke-opacity="0.4"/>
              <line class="dial-tick" x1="22" y1="4" x2="22" y2="7.5" stroke="#4de1c1" stroke-width="2" stroke-linecap="round"/>
              <line class="dial-tick" x1="4.5" y1="22" x2="8" y2="22" stroke="#4de1c1" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.6"/>
              <line class="dial-tick" x1="39.5" y1="22" x2="36" y2="22" stroke="#4de1c1" stroke-width="1.8" stroke-linecap="round" stroke-opacity="0.6"/>
              <circle cx="13" cy="13" r="1" fill="#4de1c1" fill-opacity="0.45"/>
              <circle cx="31" cy="13" r="1" fill="#4de1c1" fill-opacity="0.45"/>
              <circle class="dial-moon" cx="22" cy="4.5" r="2.2" fill="#dff76d"/>
              <path class="wave-back" d="M6 23 C12 18, 17 27, 24 22 C29 18, 34 25, 38 21 A18 18 0 0 1 6 23 Z" fill="#4de1c1" fill-opacity="0.28"/>
              <path class="wave-front" d="M5 26 C11 21, 16 30, 23 25 C28 21, 33 28, 39 24 A18 18 0 0 1 5 26 Z" fill="#4de1c1"/>
              <line class="clock-hand" x1="22" y1="22" x2="22" y2="10.5" stroke="#4de1c1" stroke-width="2.2" stroke-linecap="round"/>
              <line class="clock-hand" x1="22" y1="22" x2="29" y2="17" stroke="#4de1c1" stroke-width="2.5" stroke-linecap="round"/>
              <circle class="clock-center" cx="22" cy="22" r="2.8" fill="#4de1c1"/>
              <circle cx="22" cy="22" r="1.2" fill="#081e28"/>
            </svg>`;

const oldTopBrandHtml = `<a class="brand" href="#" aria-label="Maré Certa — início">
          <span class="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 44 44"><circle cx="31" cy="13" r="6"/><path d="M5 24c6-7 11-7 17 0s11 7 17 0v8c-6 7-11 7-17 0S11 25 5 32z"/></svg>
          </span>
          <span>MARÉ <b>CERTA</b></span>
        </a>`;

const newTopBrandHtml = `<a class="brand" href="./" aria-label="Hora da Maré — início">
          <span class="brand-mark" aria-hidden="true">
            ${brandLogoSvgHtml}
          </span>
          <span>HORA DA <b>MARÉ</b></span>
        </a>`;

const oldFavicon = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%23061b2a'/%3E%3Cpath d='M10 33c8-10 14-10 22 0s14 10 22 0v10c-8 10-14 10-22 0s-14-10-22 0z' fill='%234de1c1'/%3E%3Ccircle cx='44' cy='18' r='8' fill='%23dff76d'/%3E%3C/svg%3E" />`;

const newFavicon = `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' fill='none'%3E%3Crect width='64' height='64' rx='16' fill='%23061b2a'/%3E%3Ccircle cx='32' cy='32' r='24' stroke='%234de1c1' stroke-width='2.6' stroke-opacity='0.4'/%3E%3Cline x1='32' y1='8' x2='32' y2='13' stroke='%234de1c1' stroke-width='2.6' stroke-linecap='round'/%3E%3Cline x1='8' y1='32' x2='13' y2='32' stroke='%234de1c1' stroke-width='2.6' stroke-linecap='round' stroke-opacity='0.6'/%3E%3Cline x1='56' y1='32' x2='51' y2='32' stroke='%234de1c1' stroke-width='2.6' stroke-linecap='round' stroke-opacity='0.6'/%3E%3Ccircle cx='32' cy='9' r='3.2' fill='%23dff76d'/%3E%3Cpath d='M10 37 C18 30, 25 42, 35 35 C42 29, 49 39, 54 33 A24 24 0 0 1 10 37 Z' fill='%234de1c1' fill-opacity='0.3'/%3E%3Cpath d='M9 41 C17 34, 24 46, 33 39 C40 33, 47 43, 55 37 A24 24 0 0 1 9 41 Z' fill='%234de1c1'/%3E%3Cline x1='32' y1='32' x2='32' y2='16' stroke='%234de1c1' stroke-width='3' stroke-linecap='round'/%3E%3Cline x1='32' y1='32' x2='42' y2='25' stroke='%234de1c1' stroke-width='3.2' stroke-linecap='round'/%3E%3Ccircle cx='32' cy='32' r='3.8' fill='%234de1c1'/%3E%3Ccircle cx='32' cy='32' r='1.8' fill='%23061b2a'/%3E%3C/svg%3E" />`;

html = replace(html, '<meta name="viewport" content="width=device-width, initial-scale=1.0" />', '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />');
html = replace(html, oldTopBrandHtml, newTopBrandHtml);
html = replace(html, oldFavicon, newFavicon);
html = replace(html, '<link rel="stylesheet" href="./styles.css" />', '<link rel="manifest" href="./manifest.webmanifest" />\n    <link rel="apple-touch-icon" sizes="180x180" href="./assets/pwa-app-icon.jpg" />\n    <meta name="apple-mobile-web-app-capable" content="yes" />\n    <meta name="mobile-web-app-capable" content="yes" />\n    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />\n    <meta name="apple-mobile-web-app-title" content="Hora da Maré" />\n    <link rel="stylesheet" href="./styles.css" />\n    <link rel="stylesheet" href="./versao-b.css" />');
html = replace(
  html,
  '<meta name="description" content="Maré Certa reúne marés, vento e lua para você planejar a próxima pescaria." />',
  `<meta id="dynamicSeoDescription" name="description" content="${defaultSeoMeta.description}" />
    <meta id="dynamicSeoKeywords" name="keywords" content="${defaultSeoMeta.keywords}, tabua de mare recife, tabua de mare salvador, tabua de mare natal, tabua da mare porto de galinhas, tabua da mare fortaleza, tabua da mare santos, tabua da mare rio de janeiro, tabua da mare florianopolis" />
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="google-site-verification" content="EZgQnE2Pfv6nR0NubeHIlQWPEDokXEQiPK8BbRGt5zM" />
    <meta name="author" content="Hora da Maré" />
    <link id="dynamicCanonicalLink" rel="canonical" href="https://horadamare.com.br/" />

    <!-- Open Graph / Facebook / WhatsApp / Google Discover -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hora da Maré" />
    <meta property="og:locale" content="pt_BR" />
    <meta id="ogTitle" property="og:title" content="${defaultSeoMeta.ogTitle}" />
    <meta id="ogDescription" property="og:description" content="${defaultSeoMeta.ogDescription}" />
    <meta id="ogUrl" property="og:url" content="https://horadamare.com.br/" />
    <meta id="ogImage" property="og:image" content="https://horadamare.com.br/assets/chumbada-oficial-banner.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta id="ogImageAlt" property="og:image:alt" content="${defaultSeoMeta.ogImageAlt}" />

    <!-- Twitter / X Cards -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta id="twitterTitle" name="twitter:title" content="${defaultSeoMeta.twitterTitle}" />
    <meta id="twitterDescription" name="twitter:description" content="${defaultSeoMeta.twitterDescription}" />
    <meta id="twitterImage" name="twitter:image" content="https://horadamare.com.br/assets/chumbada-oficial-banner.png" />

    <!-- Geo Meta Tags Dinâmicas para SEO Local -->
    <meta id="geoRegion" name="geo.region" content="${defaultSeoMeta.geoRegion}" />
    <meta id="geoPlacename" name="geo.placename" content="${defaultSeoMeta.geoPlacename}" />
    <meta id="geoPosition" name="geo.position" content="${defaultSeoMeta.geoPosition}" />
    <meta id="geoIcbm" name="ICBM" content="${defaultSeoMeta.geoIcbm}" />

    <!-- Schema.org JSON-LD Dinâmico (WebApplication + Place + BreadcrumbList + Dataset + FAQPage) -->
    <script id="dynamicJsonLd" type="application/ld+json">${JSON.stringify(defaultSeoMeta.jsonLd)}</script>

    <!-- Google Analytics 4 (GA4) -->
    <script async src="https://www.googletagmanager.com/gtag/js?id=G-1QKQQT82VJ"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){dataLayer.push(arguments);}
      gtag('js', new Date());
      gtag('config', 'G-1QKQQT82VJ');
    </script>`
);
html = replace(html, '<title>Maré Certa — planeje sua pescaria</title>', `<title>${defaultSeoMeta.title}</title>`);
html = replace(html, '<body>', '<body class="preview-b">');
html = replace(html, '<link rel="preconnect" href="https://geocoding-api.open-meteo.com" />', '<link rel="preconnect" href="https://www.googletagmanager.com" />\n    <link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />\n    <link rel="preconnect" href="https://geocoding-api.open-meteo.com" />\n    <link rel="preconnect" href="https://api.inaturalist.org" />\n    <link rel="preconnect" href="https://inaturalist-open-data.s3.amazonaws.com" />');

// Aba própria para espécies, entre "Dicas de pesca" e "Ranking"
html = replace(html, '<button id="tipsTab" role="tab" aria-controls="tipsPanel" aria-selected="false" tabindex="-1" type="button">Dicas de pesca</button>', '<button id="tipsTab" role="tab" aria-controls="tipsPanel" aria-selected="false" tabindex="-1" type="button">Dicas de pesca</button>\n        <button id="speciesTab" role="tab" aria-controls="speciesPanel" aria-selected="false" tabindex="-1" type="button">Espécies</button>');

// Topbar right actions: Notif Bell + PWA Install App Button + Live Status Pill
html = replace(
  html,
  '<div class="live-pill"><span></span> Previsão atualizada</div>',
  `<div class="topbar-right-actions">
          <button id="notifBellBtn" class="notif-bell-btn" type="button" aria-label="Notificações de mensagens nos seus troféus" title="Notificações de comentários">
            <span class="bell-icon" aria-hidden="true">🔔</span>
            <span id="notifBellBadge" class="notif-bell-badge" hidden>0</span>
          </button>
          <button id="pwaHeaderInstallBtn" class="pwa-header-install-btn" type="button" aria-label="Instalar aplicativo Hora da Maré na tela inicial">
            <svg class="pwa-header-btn-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 3v10m0 0l-3.5-3.5m3.5 3.5l3.5-3.5M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/>
            </svg>
            <span>Instalar app</span>
          </button>
          <button id="mobileAccountBtn" class="mobile-account-btn" type="button" aria-label="Entrar ou acessar perfil" title="Entrar / Perfil">
            <svg class="mobile-account-icon" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 21a8 8 0 0 0-16 0" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span id="mobileAccountLabel" class="mobile-account-label">Entrar</span>
            <span id="mobileAccountProDot" class="mobile-account-pro-dot" aria-label="Membro PRO" hidden>👑</span>
          </button>
          <div class="live-pill"><span></span> Previsão atualizada</div>
        </div>`
);

// Ranking Tab com Badge de Notificações + Aba Torneios
html = replace(
  html,
  '<button id="rankingTab" role="tab" aria-controls="rankingPanel" aria-selected="false" tabindex="-1" type="button">Ranking & capturas</button>',
  '<button id="rankingTab" role="tab" aria-controls="rankingPanel" aria-selected="false" tabindex="-1" type="button"><span>Ranking & capturas</span><span id="rankingTabBadge" class="ranking-tab-badge" hidden>0</span></button>\n        <button id="tournamentsTab" role="tab" aria-controls="tournamentsPanel" aria-selected="false" tabindex="-1" type="button"><span>🏆 Torneios</span></button>'
);

// Smart App Banner & Quick Spot Bar right below topbar
html = replace(html, '<nav class="view-tabs"', `<aside id="pwaSmartBanner" class="pwa-smart-banner" aria-label="Instalar aplicativo Hora da Maré na tela inicial" hidden>
        <div class="pwa-smart-banner-left">
          <img src="./assets/pwa-app-icon.jpg" width="46" height="46" alt="Ícone do App Hora da Maré" class="pwa-smart-banner-icon" />
          <div class="pwa-smart-banner-text">
            <div class="pwa-smart-banner-badges">
              <span class="pwa-free-tag">APP OFICIAL · GRÁTIS</span>
              <span class="pwa-stars" aria-label="Avaliação 5 estrelas">★★★★★</span>
            </div>
            <strong>Hora da Maré na sua Tela Inicial</strong>
            <p>Acesse a tábua de maré em 1 toque, em tela cheia e sem ocupar memória do celular.</p>
          </div>
        </div>
        <div class="pwa-smart-banner-actions">
          <button id="pwaBannerInstallBtn" class="primary-button pwa-banner-cta" type="button">Adicionar à Tela Inicial</button>
          <button id="pwaBannerDismissBtn" class="pwa-banner-close" type="button" aria-label="Fechar sugestão de aplicativo">×</button>
        </div>
      </aside>

      <div class="spot-quick-strip" aria-label="Praias e pontos rápidos">
        <div class="spot-strip-label"><span aria-hidden="true">🧭</span><span>PRAIAS & PONTOS</span></div>
        <div id="spotQuickBar" class="spot-quick-bar" role="group" aria-label="Atalhos de praias">${preRenderedSpotQuickBarHtml}</div>
        <button id="favLocationBtn" class="fav-spot-btn" type="button" aria-pressed="false">☆ Favoritar praia</button>
      </div>

      <nav class="view-tabs"`);

// Upgraded Hero + Next Window with Progress Bar, Solunar Sync Badge, and Alert Reminder Button
html = html.replace(/<section class="intro" aria-labelledby="pageTitle">[\s\S]*?<\/section>/, `<section class="intro b-intro" aria-labelledby="pageTitle">
          <div class="b-hero-copy">
            <div class="b-eyebrow-row"><p class="eyebrow">AO RITMO DO MAR · SURFCASTING</p><span id="heroProPill" class="b-pro-pill is-free">VERSÃO GRATUITA</span></div>
            <h1 id="pageTitle"><span id="heroSeoH1" class="hero-seo-kicker">${defaultSeoMeta.heading}</span>Seu próximo encontro<br><em>com o mar.</em></h1>
            <p class="b-intro-note">Tábua de maré oficial, períodos solunares, recomendação dinâmica de equipamento e diário de capturas em tempo real.</p>
            <div class="today-line"><span id="todayLabel">Hoje</span><span id="dataStatus">Buscando dados…</span></div>
          </div>
          <article id="nextWindow" class="b-next-window" aria-labelledby="nextWindowTitle" aria-busy="true">
            <div class="b-next-top"><span class="b-status-dot"></span><span>SEU PRÓXIMO HORÁRIO</span><svg viewBox="0 0 64 32" aria-hidden="true"><path d="M2 18 Q16 0 30 18 T60 18 M2 27 Q16 9 30 27 T60 27"/></svg></div>
            <h2 id="nextWindowTitle">Buscando sua próxima janela</h2>
            <strong id="nextWindowHours">—</strong>
            <p id="nextWindowDate">Consultando os horários de maré…</p>
            <span id="nextWindowSyncBadge" class="b-sync-badge" hidden></span>
            <div id="nextWindowProgressWrap" class="b-window-progress" hidden>
              <div class="b-progress-track"><span id="nextWindowProgressBar" style="width:0%"></span></div>
              <small id="nextWindowProgressText"></small>
            </div>
            <div class="b-next-bottom">
              <span id="nextWindowCountdown">Atualizando…</span>
              <div class="b-next-actions">
                <button id="windowAlertBtn" class="b-alert-btn" type="button" aria-pressed="false">🔔 Lembrar janela</button>
                <a id="nextWindowLink" href="#windowsB" aria-label="Ver janelas da próxima maré alta">Ver janela <span aria-hidden="true">↘</span></a>
              </div>
            </div>
          </article>
        </section>`);

// Bússola Náutica Estilizada Maré Certa no Card de Vento
html = replace(
  html,
  `<article class="condition-card card">
              <div class="condition-icon compass" aria-hidden="true"><span id="windArrow">↑</span></div>
              <div><p class="eyebrow">VENTO</p><h3><span id="windSpeed">—</span> km/h</h3><p id="windDirection">Direção —</p></div>
            </article>`,
  `<article class="condition-card card condition-card-wind">
              <div class="condition-icon compass nautical-compass" aria-label="Bússola de direção do vento">
                <div class="compass-dial" aria-hidden="true">
                  <span class="compass-cardinal compass-n">N</span>
                  <span class="compass-cardinal compass-e">L</span>
                  <span class="compass-cardinal compass-s">S</span>
                  <span class="compass-cardinal compass-w">O</span>
                  <span class="compass-tick compass-tick-ne"></span>
                  <span class="compass-tick compass-tick-se"></span>
                  <span class="compass-tick compass-tick-sw"></span>
                  <span class="compass-tick compass-tick-nw"></span>
                  <div class="compass-ring"></div>
                </div>
                <div id="windArrow" class="compass-needle-wrap" aria-hidden="true">
                  <svg class="compass-needle-svg" viewBox="0 0 54 54" width="54" height="54" fill="none">
                    <!-- Agulha Norte: Direção ativa do vento (Verde Menta / Aqua Náutico) -->
                    <polygon points="27,4 32,24 27,27 22,24" fill="url(#needleNorthGrad)" stroke="#4de1c1" stroke-width="0.8"/>
                    <polygon points="27,4 27,27 22,24" fill="#75ffd6"/>
                    <!-- Agulha Sul: Contrapeso / Cauda Náutica (Coral Escuro / Alerta) -->
                    <polygon points="27,50 31,30 27,27 23,30" fill="url(#needleSouthGrad)" stroke="rgba(255, 99, 99, 0.75)" stroke-width="0.8"/>
                    <polygon points="27,50 27,27 23,30" fill="#ff7a7a"/>
                    <!-- Pivô Central Náutico -->
                    <circle cx="27" cy="27" r="5.5" fill="#041620" stroke="#4de1c1" stroke-width="1.8"/>
                    <circle cx="27" cy="27" r="2.2" fill="#4de1c1"/>
                    <defs>
                      <linearGradient id="needleNorthGrad" x1="27" y1="4" x2="27" y2="27" gradientUnits="userSpaceOnUse">
                        <stop stop-color="#4de1c1"/>
                        <stop offset="1" stop-color="#0a4b41"/>
                      </linearGradient>
                      <linearGradient id="needleSouthGrad" x1="27" y1="27" x2="27" y2="50" gradientUnits="userSpaceOnUse">
                        <stop stop-color="#4a1515"/>
                        <stop offset="1" stop-color="#ff4d4d"/>
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div><p class="eyebrow">VENTO</p><h3><span id="windSpeed">—</span> km/h</h3><p id="windDirection">Direção —</p></div>
            </article>`
);

// Bloco Integrado de Temperatura (Ar + Mar) na Barra de UV
html = replace(
  html,
  '<div class="uv-temperature"><span>Temperatura do dia</span><strong id="dayTemperature">—</strong></div>',
  `<div class="uv-temperature uv-combined-temperature">
            <div class="uv-temp-col">
              <span><span aria-hidden="true">🌡️</span> AR DO DIA</span>
              <strong id="dayTemperature">—</strong>
            </div>
            <div class="uv-temp-divider" id="seaTempDivider" aria-hidden="true"></div>
            <div class="uv-temp-col" id="seaTempCol">
              <span><span aria-hidden="true">🌊</span> ÁGUA DO MAR</span>
              <strong id="seaTemperature" class="sea-temp-value">—</strong>
            </div>
          </div>`
);

const summary = html.match(/<section class="daily-summary card"[\s\S]*?<\/section>/)?.[0];
const windows = html.match(/<section class="window-section"[\s\S]*?<\/section>/)?.[0];
if (!summary || !windows) throw new Error('Seções de previsão não encontradas.');
html = html.replace(summary, '').replace(windows, '');

// Solunar & Smart Tackle Advisor Section right after windowsB
const solunarTackleHtml = `<section id="solunarTackleSection" class="b-intel-grid" aria-label="Atividade Solunar e Consultor de Equipamento">
          <article class="card b-intel-card" aria-labelledby="solunarTitle">
            <div class="card-heading">
              <div><p class="eyebrow">TABELA SOLUNAR · FASES & TRÂNSITO</p><h2 id="solunarTitle">Períodos de atividade.</h2></div>
            </div>
            <p class="b-intel-sub">Períodos Maiores (trânsito lunar) e Menores (nascer/pôr da lua). Quando coincidem com a janela da maré alta, formam a Hora de Ouro.</p>
            <div id="solunarPanelContent" class="solunar-body"><p class="empty-note">Calculando tabela solunar…</p></div>
          </article>
          <article class="card b-intel-card" aria-labelledby="tackleTitle">
            <div class="card-heading">
              <div><p class="eyebrow">CONSULTOR DE PRAIA · SURFCASTING</p><h2 id="tackleTitle">Equipamento sugerido.</h2></div>
              <span id="tackleProBadge" class="pro-feature-pill is-pro-locked" data-pro-action="equipamento">🔒 Exclusivo PRO</span>
            </div>
            <p class="b-intel-sub">Recomendação automática de chumbada, chicote e linha calculada a partir da altura das ondas, período e vento previstos para o dia.</p>
            <div id="tackleAdvisorContent" class="tackle-body"><p class="empty-note">Avaliando condições do mar…</p></div>
          </article>
        </section>`;

// Transforma a seção de janelas em cabeçalho no topo (removendo a sidebar lateral esquerda interna)
const upgradedWindowsHtml = `<section id="windowsB" class="window-section card" aria-labelledby="windowTitle">
          <div class="card-heading window-head">
            <div>
              <p class="eyebrow">JANELAS DE PESCA</p>
              <h2 id="windowTitle">Janelas sugeridas pela maré.</h2>
            </div>
            <span class="window-rule-pill">4h antes da maré alta</span>
          </div>
          <p class="window-subnote">Cada janela começa quatro horas antes do pico da maré alta. A nota combina vento, ondas e rajadas para indicar a facilidade da pescaria da areia.</p>
          <div id="fishingWindows" class="window-list">
            <div class="window-card skeleton"></div><div class="window-card skeleton"></div>
          </div>
        </section>`;

// Right Sidebar for Condições de Pesca: Google AdSense Units + Compliance & Transparência (Termos de Uso, Política de Privacidade e LGPD)
const rightPartnerSidebarHtml = `<aside id="partnerSidebar" class="b-partner-sidebar" aria-label="Espaço Publicitário Google AdSense e Conformidade">
            <!-- Bloco 1: Google AdSense Destaque Topo -->
            <article class="card partner-sidebar-card adsense-sidebar-card adsense-top-card" aria-label="Espaço Publicitário Google AdSense">
              <div class="card-heading">
                <div>
                  <p class="eyebrow">GOOGLE ADSENSE</p>
                  <h3 class="partner-card-title">Publicidade Recomendada</h3>
                </div>
                <span class="ad-tag">Anúncio</span>
              </div>
              <div class="adsense-slot-container" id="adsenseTopSlot">
                <!-- Tag Google AdSense: substitua data-ad-client e data-ad-slot após a aprovação -->
                <ins class="adsbygoogle"
                     style="display:block"
                     data-ad-client="ca-pub-0000000000000000"
                     data-ad-slot="0000000001"
                     data-ad-format="rectangle"
                     data-full-width-responsive="true"></ins>
                <div class="native-ad-preview">
                  <span class="native-ad-eyebrow">EQUIPAMENTOS DE PESCA &amp; PRAIA</span>
                  <strong class="native-ad-title">Iscas, Acessórios e Materiais</strong>
                  <p class="native-ad-text">Anúncios relevantes do Google AdSense selecionados para a sua pescaria de praia e costeira.</p>
                  <span class="native-ad-cta">Anúncios Google ↗</span>
                </div>
              </div>
            </article>

            <!-- Bloco 2: Google AdSense Equipamentos e Varas -->
            <article class="card partner-sidebar-card adsense-sidebar-card adsense-secondary-card" aria-label="Espaço Publicitário Parceiro">
              <div class="card-heading">
                <div>
                  <p class="eyebrow">OFERTAS DE SURFCASTING</p>
                  <h3 class="partner-card-title">Equipamento Parceiro</h3>
                </div>
                <span class="ad-tag">Anúncio</span>
              </div>
              <div class="adsense-slot-container" id="adsenseSidebarSlot">
                <ins class="adsbygoogle"
                     style="display:block"
                     data-ad-client="ca-pub-0000000000000000"
                     data-ad-slot="0000000002"
                     data-ad-format="rectangle"
                     data-full-width-responsive="true"></ins>
                <div class="native-ad-preview">
                  <span class="native-ad-eyebrow">PESCA DE PRAIA &amp; COSTEIRA</span>
                  <strong class="native-ad-title">Varas, Molinetes e Linhas</strong>
                  <p class="native-ad-text">Confira os materiais e ofertas selecionados para a sua próxima pescaria.</p>
                  <span class="native-ad-cta">Ver ofertas de parceiros ↗</span>
                </div>
              </div>
            </article>

            <!-- Bloco 3: Google AdSense Turismo Náutico, Pousadas e Barcos (Mocado para Credenciais Futuras) -->
            <article class="card partner-sidebar-card adsense-sidebar-card adsense-tertiary-card" aria-label="Espaço Publicitário Parceiro">
              <div class="card-heading">
                <div>
                  <p class="eyebrow">TURISMO NÁUTICO &amp; AVENTURA</p>
                  <h3 class="partner-card-title">Pousadas, Barcos e Guias</h3>
                </div>
                <span class="ad-tag">Anúncio</span>
              </div>
              <div class="adsense-slot-container" id="adsenseTertiarySlot">
                <!-- Tag Google AdSense: substitua data-ad-client e data-ad-slot após a aprovação da conta AdSense -->
                <ins class="adsbygoogle"
                     style="display:block"
                     data-ad-client="ca-pub-0000000000000000"
                     data-ad-slot="0000000003"
                     data-ad-format="rectangle"
                     data-full-width-responsive="true"></ins>
                <div class="native-ad-preview">
                  <span class="native-ad-eyebrow">EXPEDIÇÕES &amp; HOSPEDAGEM COSTEIRA</span>
                  <strong class="native-ad-title">Passeios, Barcos e Pousadas</strong>
                  <p class="native-ad-text">Hospedagens próximas aos melhores pontos de pesca, aluguel de barcos e guias locais da região.</p>
                  <span class="native-ad-cta">Ver parceiros recomendados ↗</span>
                </div>
              </div>
            </article>
          </aside>`;

html = replace(
  html,
  '<section class="dashboard"',
  `<div class="b-forecast-with-sidebar">\n          <div class="b-forecast-main">\n        ` +
    upgradedWindowsHtml +
    '\n\n        ' +
    solunarTackleHtml +
    '\n\n        <section class="dashboard"'
);
const sargassumSummaryHtml = `<section id="sargassumSection" class="daily-summary sargassum-section card" aria-labelledby="summaryTitle" aria-live="polite">
          <div class="summary-heading sargassum-heading">
            <div>
              <p class="eyebrow">ÍNDICE DE SARGAÇO DINÂMICO · MONITORAMENTO COSTEIRO</p>
              <div class="sargassum-title-wrap">
                <h2 id="summaryTitle">Calculando índice de sargaço…</h2>
                <span id="sargassumLevelBadge" class="sargassum-level-badge" data-tone="moderate">CALCULANDO</span>
              </div>
              <p class="sargassum-formula-note"><span>Colabore:</span> Ajude o Maré Certa a melhorar o índice confirmando a situação da praia abaixo.</p>
            </div>
            <p id="summaryDate"></p>
          </div>
          <div id="summaryCards" class="summary-grid sargassum-grid"></div>

          <!-- Confirmação e Votação Comunitária Diária dos Pescadores (Like / Dislike) -->
          <div id="sargassumCommunityVote" class="sargassum-community-vote-card">
            <div class="sargassum-vote-top-row">
              <div class="sargassum-vote-copy">
                <span class="sargassum-vote-eyebrow">PESCADORES PRESENTES · CONFIRMAÇÃO DE SARGAÇO</span>
                <h4 class="sargassum-vote-title">Esteve no mar nesta praia hoje? A previsão de sargaço confere com a realidade?</h4>
              </div>
              <div id="sargassumVoteStats" class="sargassum-vote-stats">
                <span id="sargassumVotePercent" class="sargassum-percent-badge is-neutral">Sem votos ainda hoje</span>
                <small id="sargassumVoteCount" class="sargassum-count-text">0 pescadores votaram hoje</small>
              </div>
            </div>

            <div class="sargassum-vote-bottom-row">
              <div class="sargassum-vote-btns-wrap">
                <button id="sargassumVoteAgreeBtn" type="button" class="sargassum-pill-btn is-agree" title="Confirmar que a previsão confere com o mar hoje">
                  <span class="pill-emoji">👍</span> <span>Confere com o mar</span> <strong id="sargassumAgreeCount" class="pill-count">0</strong>
                </button>
                <button id="sargassumVoteDisagreeBtn" type="button" class="sargassum-pill-btn is-disagree" title="Informar que o mar está diferente da previsão">
                  <span class="pill-emoji">👎</span> <span>Não confere</span> <strong id="sargassumDisagreeCount" class="pill-count">0</strong>
                </button>
              </div>
              <p id="sargassumVoteNoticeText" class="sargassum-date-notice">📅 Votação em tempo real disponível para o dia de hoje. Participe!</p>
            </div>
          </div>
        </section>`;

html = replace(html, '<section id="marinePanel"', sargassumSummaryHtml + '\n\n        <section id="marinePanel"');
html = replace(
  html,
  '<section id="errorBox" class="error-box" hidden>',
  `</div>\n          ${rightPartnerSidebarHtml}\n        </div>\n        <section id="errorBox" class="error-box" hidden>`
);

html = replace(html, '<div class="legend"><span class="dot high"></span> Alta <span class="dot low"></span> Baixa</div>', '<div class="legend"><span id="tideAmplitudeBadge" class="amplitude-badge" hidden></span><span class="dot high"></span> Alta <span class="dot low"></span> Baixa</div>');
html = html.replace(/(<svg id="tideChart"[^>]*><\/svg>)/, '$1\n              <div id="chartTooltip" class="b-chart-tooltip" hidden></div>');
html = replace(html, '<div class="tide-events"', `<div id="chartTools" class="b-chart-tools" hidden><div class="b-chart-readout"><label for="chartScrub">Explore a maré hora a hora</label><output id="chartReadout" for="chartScrub">—</output></div><input id="chartScrub" type="range" min="0" max="1" value="0" step="1" aria-label="Horário na curva de maré"><div class="b-chart-legend"><span><i></i> Janelas sugeridas (4h antes da alta)</span><span><i class="solunar-bar-icon"></i> Período Solunar Maior</span><span>Toque na curva ou deslize</span></div></div>\n            <div class="tide-events"`);

// Interactive Species & Bait Catalog in its own #speciesPanel
const speciesCatalogHtml = `
        <section id="speciesCatalogSection" class="species-catalog-section" aria-labelledby="speciesCatalogTitle">
          <div class="species-catalog-header card">
            <div class="species-header-top">
              <div>
                <p class="eyebrow">GUIA DE CAMPO · <span id="speciesRegionEyebrow">LITORAL BRASILEIRO</span></p>
                <h2 id="speciesCatalogTitle">Catálogo de espécies, iscas e montagens.</h2>
                <p id="speciesRegionNote" class="species-region-note">Consulte onde cada peixe costuma encostar na praia, as iscas mais produtivas, numeração de anzol e o tamanho mínimo para pesca consciente.</p>
              </div>
              <span id="speciesCatalogCount" class="ranking-count">Carregando espécies…</span>
            </div>
            <div class="species-filters-bar">
              <label class="species-search-wrap">
                <span class="sr-only">Buscar espécie ou isca</span>
                <input id="speciesSearchInput" type="search" placeholder="Buscar peixe ou isca" autocomplete="off" />
              </label>
              <div id="speciesWaterFilterGroup" class="species-filter-group" role="group" aria-label="Filtrar por ambiente: Mar ou Água Doce">
                <button type="button" data-water-filter="all" aria-pressed="true">🌍 Todos os ambientes</button>
                <button type="button" data-water-filter="mar" aria-pressed="false">🌊 Mar</button>
                <button type="button" data-water-filter="rio" aria-pressed="false">🏞️ Água Doce</button>
              </div>
              <div class="species-filter-group" role="group" aria-label="Filtrar por zona da praia ou rio">
                <button type="button" data-zone-filter="all" aria-pressed="true">Todas as zonas</button>
                <button type="button" data-zone-filter="beira" aria-pressed="false">Beira &amp; Margem</button>
                <button type="button" data-zone-filter="canais" aria-pressed="false">Canais &amp; Corredeiras</button>
                <button type="button" data-zone-filter="fundo" aria-pressed="false">2º Valão &amp; Poços</button>
                <button type="button" data-zone-filter="estruturas" aria-pressed="false">Recifes, Pedras &amp; Galhadas</button>
              </div>
              <div id="speciesBaitFilterGroup" class="species-filter-group" role="group" aria-label="Filtrar por isca">
                <span id="speciesBaitProBadge" class="bait-filter-pro-tag is-pro-locked" data-pro-action="filtro_iscas">🔒 Por isca · PRO</span>
                <button type="button" data-bait-filter="all" aria-pressed="true">Todas as iscas</button>
                <button type="button" data-bait-filter="Camarão" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🦐 Camarão</button>
                <button type="button" data-bait-filter="Sarnambi" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🐚 Sarnambi</button>
                <button type="button" data-bait-filter="Tatuíra" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🦀 Tatuíra</button>
                <button type="button" data-bait-filter="Corrupto" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🦞 Corrupto</button>
                <button type="button" data-bait-filter="Ouriço" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🟣 Ouriço</button>
                <button type="button" data-bait-filter="Sardinha" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🐟 Sardinha</button>
                <button type="button" data-bait-filter="Lula" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🦑 Lula</button>
                <button type="button" data-bait-filter="Isca Viva" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🐠 Isca Viva</button>
                <button type="button" data-bait-filter="Massa" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🌽 Massa &amp; Grãos</button>
                <button type="button" data-bait-filter="Artificial" aria-pressed="false" class="is-pro-locked-btn"><span class="bait-lock-icon" aria-hidden="true">🔒</span> 🪝 Artificial</button>
              </div>
            </div>
          </div>
          <div id="speciesCatalogGrid" class="species-catalog-grid" aria-live="polite"></div>
          <p class="chart-note species-photo-note">Fotos: comunidade <a href="https://www.inaturalist.org/" target="_blank" rel="noreferrer">iNaturalist</a>, licenças Creative Commons, com crédito em cada foto. A lista é filtrada automaticamente pela região do local selecionado no topo.</p>
        </section>`;

const speciesPanelHtml = `

      <main id="speciesPanel" role="tabpanel" aria-labelledby="speciesTab" hidden>
        <section class="intro tips-intro species-intro" aria-labelledby="speciesTitle">
          <div><p class="eyebrow">ESPÉCIES DA SUA REGIÃO</p><h2 id="speciesTitle" class="panel-hero-heading">Quem encosta<br><em>na sua praia.</em></h2></div>
          <div class="intro-aside"><p>Peixes comuns no trecho do litoral do local escolhido, com iscas, anzol, melhor maré e tamanho mínimo para pesca consciente.</p><p class="tips-note">Troque o local de pesca no topo e a lista se ajusta à nova região.</p></div>
        </section>${speciesCatalogHtml}
      </main>`;

html = replace(html, '</section>\n      </main>\n\n      <main id="rankingPanel"', `</section>\n      </main>${speciesPanelHtml}\n\n      <main id="rankingPanel"`);
html = replace(html, '<h1 id="tipsTitle">Antes de lançar,<br><em>observe o mar.</em></h1>', '<h2 id="tipsTitle" class="panel-hero-heading">Antes de lançar,<br><em>observe o mar.</em></h2>');
html = replace(html, '<div><p class="eyebrow">COMUNIDADE MARÉ CERTA</p><h1>Quem pesca,<br><em>faz história.</em></h1></div>', '<div><p class="eyebrow">COMUNIDADE HORA DA MARÉ</p><h2 class="panel-hero-heading">Quem pesca,<br><em>faz história.</em></h2></div>');

// Replace rip-current banner with YouTube Channel recommendation for novice fishermen
const ytRecommendationHtml = `<aside class="tips-youtube-card" aria-labelledby="youtubeChannelTitle">
          <div class="tips-youtube-content">
            <div class="tips-youtube-badge">
              <span class="youtube-play-icon" aria-hidden="true">▶</span>
              <span>CANAL RECOMENDADO NO YOUTUBE · DICAS PARA NOVATOS</span>
            </div>
            <h2 id="youtubeChannelTitle">Aprenda na prática com Júlio Marinho Pesca</h2>
            <p>Canal que ajuda pescadores novatos a evoluírem na pesca de praia: arremessos, montagens de chicotes, leitura do mar, nós e equipamentos essenciais direto na areia.</p>
          </div>
          <a class="tips-youtube-btn" href="https://www.youtube.com/@juliomarinhopesca" target="_blank" rel="noreferrer" aria-label="Acessar o canal Júlio Marinho Pesca no YouTube">
            <span class="yt-btn-icon" aria-hidden="true">▶</span>
            <span>Acessar canal no YouTube ↗</span>
          </a>
        </aside>`;

const safetyAsideRegex = /<aside class="tips-safety" aria-labelledby="tipsSafetyTitle">[\s\S]*?<\/aside>/;
if (!safetyAsideRegex.test(html)) throw new Error('Bloco tips-safety não encontrado no HTML.');
html = html.replace(safetyAsideRegex, ytRecommendationHtml);

// Carrossel Náutico de Chumbadas · Surfcasting & Praia (Opção 1: Card Flow Náutico)
const sinkersCarouselHtml = `        <!-- GUIA VISUAL DE CHUMBADAS · SURFCASTING (OPÇÃO 1: CARD FLOW NÁUTICO) -->
        <section id="sinkersCarouselSection" class="sinkers-carousel-section card" aria-labelledby="sinkersCarouselTitle">
          <div class="sinkers-carousel-header">
            <div class="sinkers-header-titles">
              <span class="eyebrow">⚓ GUIA VISUAL DE CHUMBADAS · SURFCASTING &amp; PRAIA</span>
              <h2 id="sinkersCarouselTitle">Qual tipo de chumbada usar?</h2>
              <p class="sinkers-subtitle">Deslize para os lados para escolher o formato ideal para cada condição de vento, repuxo e tipo de fundo.</p>
            </div>
            <div class="sinkers-nav-controls" aria-label="Navegação do carrossel de chumbadas">
              <button id="sinkersPrevBtn" class="sinkers-nav-btn" type="button" aria-label="Chumbada anterior">‹</button>
              <button id="sinkersNextBtn" class="sinkers-nav-btn" type="button" aria-label="Próxima chumbada">›</button>
            </div>
          </div>

          <div class="sinkers-carousel-track" id="sinkersCarouselTrack" role="region" aria-label="Carrossel de tipos de chumbada">
            <!-- 1. Gota (Torpedo) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-distance">🚀 Máxima Distância</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-gota.jpg" alt="Chumbada Gota Torpedo" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Gota (Torpedo)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar de arremessos longos (máxima distância) em praias com mar calmo a moderado.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Calmo a Médio</span>
                <span>🏖️ Fundo: Areia Limpa</span>
              </div>
            </article>

            <!-- 2. Pirâmide -->
            <article class="sinker-card">
              <span class="sinker-badge badge-holding">📐 Fixação em Repuxo</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-piramide.jpg" alt="Chumbada Pirâmide" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Pirâmide</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar fixar e travar a isca na areia fofa com correnteza ou repuxo moderado.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Correnteza Moderada</span>
                <span>🏖️ Fundo: Areia Fofa</span>
              </div>
            </article>

            <!-- 3. Garra (Aranha) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-storm">⚓ Ancoragem Extrema</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-garra.png" alt="Chumbada Garra Aranha" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Garra (Aranha)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar ancorar a linha em mar agitado, ressaca pesada ou corrente lateral severa.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Ressaca / Bravo</span>
                <span>🏖️ Fundo: Canal Fundo</span>
              </div>
            </article>

            <!-- 4. Oliva (Passante) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-sensitive">🔘 Sensibilidade Livre</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-oliva.jpg" alt="Chumbada Oliva Passante" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Oliva (Passante)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar de sensibilidade máxima para peixes manhosos; a linha corre solta sem peso.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Calmo / Repouso</span>
                <span>🏖️ Fundo: Misto / Rochas</span>
              </div>
            </article>

            <!-- 5. Lápis (Prego) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-rocks">🪨 Anti-Enrosco</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-lapis.png" alt="Chumbada Lápis Prego" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Lápis (Prego)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar pescar em fundo de pedras, lajes ou cascalho sem prender nem enroscar.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Moderado</span>
                <span>🏖️ Fundo: Pedras / Lajes</span>
              </div>
            </article>

            <!-- 6. Bola (Redonda) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-rolling">🔄 Pesca de Rodada</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-bola.jpg" alt="Chumbada Bola Redonda" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Bola (Redonda)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar fazer a isca rolar com a correnteza varrendo os canais de pesca.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Correnteza Contínua</span>
                <span>🏖️ Fundo: Canal de Areia</span>
              </div>
            </article>

            <!-- 7. Sino (Pêra) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-deep">🎯 Descida Rápida</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-pera.jpg" alt="Chumbada Sino Pêra" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Sino (Pêra)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar que a chumbada chegue rápido ao fundo mantendo a linha aprumada.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Médio / Poitas</span>
                <span>🏖️ Fundo: Areia / Canal</span>
              </div>
            </article>

            <!-- 8. Cone (com Haste) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-shore">🏖️ Praia de Tombo</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-cone.jpg" alt="Chumbada Cone com Haste" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Cone (com Haste)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar de ancoragem rápida e arremesso alinhado em praia de tombo.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Ondas Pesadas</span>
                <span>🏖️ Fundo: Areia Grossa</span>
              </div>
            </article>

            <!-- 9. Ovo (com Olhal) -->
            <article class="sinker-card">
              <span class="sinker-badge badge-quick">⚡ Troca Rápida</span>
              <div class="sinker-img-wrap">
                <img src="./assets/chumbadas/chumbada-ovo.jpg" alt="Chumbada Ovo com Olhal" loading="lazy" />
              </div>
              <h3 class="sinker-name">Chumbada Ovo (com Olhal)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se precisar de boa estabilidade na areia com montagem rápida no rotor ou grampo.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🌊 Mar: Calmo a Médio</span>
                <span>🏖️ Fundo: Areia Plana</span>
              </div>
            </article>
          </div>
        </section>`;

const tipsGridEndMarker = '</article>\n        </section>\n      </main>';
// Carrossel Náutico de Anzóis · Tipos, Iscas e Fisgadas (Mesmo Card Flow Náutico)
const hooksCarouselHtml = `        <!-- GUIA VISUAL DE ANZÓIS · TIPOS & INDICAÇÕES -->
        <section id="hooksCarouselSection" class="sinkers-carousel-section hooks-carousel-section card" aria-labelledby="hooksCarouselTitle">
          <div class="sinkers-carousel-header">
            <div class="sinkers-header-titles">
              <span class="eyebrow">🎣 GUIA VISUAL DE ANZÓIS · TIPOS &amp; INDICAÇÕES</span>
              <h2 id="hooksCarouselTitle">Quais anzóis usar?</h2>
              <p class="sinkers-subtitle">Deslize para os lados para conhecer os 8 formatos mais eficientes, sua indicação de iscas e estilo de fisgada.</p>
            </div>
            <div class="sinkers-nav-controls" aria-label="Navegação do carrossel de anzóis">
              <button id="hooksPrevBtn" class="sinkers-nav-btn" type="button" aria-label="Anzol anterior">‹</button>
              <button id="hooksNextBtn" class="sinkers-nav-btn" type="button" aria-label="Próximo anzol">›</button>
            </div>
          </div>

          <div class="sinkers-carousel-track" id="hooksCarouselTrack" role="region" aria-label="Carrossel de tipos de anzóis">
            <!-- 1. Maruseigo -->
            <article class="hook-card">
              <span class="sinker-badge badge-distance">⭐ O Mais Versátil</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-maruseigo.svg" alt="Anzol Maruseigo" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol Maruseigo</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use para pesca geral com iscas naturais (camarão, corrupto e minhoca). Excelente penetração e retenção na boca do peixe.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Camarão, Minhoca, Corrupto</span>
                <span>🐟 Alvos: Pampo, Robalo, Betara, Corvina</span>
              </div>
            </article>

            <!-- 2. Chinu -->
            <article class="hook-card">
              <span class="sinker-badge badge-holding">🛡️ Boca Dura &amp; Dentes Fortes</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-chinu.svg" alt="Anzol Chinu" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol Chinu</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se enfrentar peixes com dentição cortante ou mandíbulas trituradoras. Haste curta, reforçada e ponta curvada para dentro.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Marisco, Sardinha, Massas</span>
                <span>🐟 Alvos: Sargo, Tainha, Tilápia, Piau</span>
              </div>
            </article>

            <!-- 3. Circle Hook -->
            <article class="hook-card">
              <span class="sinker-badge badge-sensitive">🔄 Fisgada Automática</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-circle-hook.svg" alt="Anzol Circle Hook" loading="lazy" />
              </div>
              <h3 class="sinker-name">Circle Hook (Circular)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use para pesca de espera sem puxar na fisgada. A ponta em 90° gira e crava perfeitamente no canto da boca, sem engolimento.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Pedaços Grandes, Sardinha</span>
                <span>🐟 Alvos: Cação, Arraia, Bagre, Garoupa</span>
              </div>
            </article>

            <!-- 4. Wide Gap -->
            <article class="hook-card">
              <span class="sinker-badge badge-quick">🦐 Iscas Vivas &amp; Volumosas</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-wide-gap.svg" alt="Anzol Wide Gap" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol Wide Gap</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use com iscas vivas ou pedaços volumosos. A curva bem aberta deixa a ponta totalmente livre para garantir a fisgada ao morder.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Camarão Vivo, Lambari</span>
                <span>🐟 Alvos: Robalo, Tucunaré, Corvina</span>
              </div>
            </article>

            <!-- 5. Offset -->
            <article class="hook-card">
              <span class="sinker-badge badge-rocks">🌿 Anti-Enrosco (Iscas Soft)</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-offset.svg" alt="Anzol Offset EWG" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol Offset (EWG)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use com iscas soft (silicone). O degrau no olhal trava a cabeça da isca e a ponta fica encostada no corpo, deslizando sem prender.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Camarão Soft, Shads, Minhocas</span>
                <span>🐟 Alvos: Robalo, Traíra, Black Bass, Badejo</span>
              </div>
            </article>

            <!-- 6. Garatéia -->
            <article class="hook-card">
              <span class="sinker-badge badge-rolling">🎯 Máxima Retenção (3 Pontas)</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-garateia.svg" alt="Garatéia Treble Hook" loading="lazy" />
              </div>
              <h3 class="sinker-name">Garatéia (Treble Hook)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use na armação de iscas artificiais (plugs de superfície e meia-água) ou vivas. Três pontas a 120° garantem retenção em botes rápidos.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Plugs, Colheres, Isca Viva</span>
                <span>🐟 Alvos: Tucunaré, Dourado, Anchova, Cavala</span>
              </div>
            </article>

            <!-- 7. Baitholder -->
            <article class="hook-card">
              <span class="sinker-badge badge-deep">🪱 Fixação de Iscas Frágeis</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-baitholder.svg" alt="Anzol Baitholder" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol Baitholder</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use se a isca for mole ou desmanchar no arremesso forte. As duas farpas traseiras na haste impedem que a isca escorregue ou dobre.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Minhoca de Praia, Lula, Sardinha</span>
                <span>🐟 Alvos: Betara, Papa-Terra, Carapau, Bagre</span>
              </div>
            </article>

            <!-- 8. O'Shaughnessy -->
            <article class="hook-card">
              <span class="sinker-badge badge-shore">⚓ Força Bruta &amp; Mar Aberto</span>
              <div class="hook-img-wrap">
                <img src="./assets/anzois/anzol-oshaughnessy.svg" alt="Anzol O'Shaughnessy" loading="lazy" />
              </div>
              <h3 class="sinker-name">Anzol O'Shaughnessy</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">FINALIDADE DIRETA</strong>
                <p class="sinker-rule-text">Use na pesca pesada, corrico ou fundo profundo com peixes gigantes. Forjado em aço espesso para suportar arrancadas violentas sem abrir.</p>
              </div>
              <div class="sinker-meta-bar">
                <span>🪱 Iscas: Bonito, Cavala, Lula Inteira</span>
                <span>🐟 Alvos: Xaréu-Preto, Olhete, Mero, Atum</span>
              </div>
            </article>
          </div>
        </section>`;

// Carrossel Náutico de Linhas de Pesca · Materiais, Vantagens e Desvantagens
const linesCarouselHtml = `        <!-- GUIA VISUAL DE LINHAS · MATERIAIS, VANTAGENS & DESVANTAGENS -->
        <section id="linesCarouselSection" class="sinkers-carousel-section lines-carousel-section card" aria-labelledby="linesCarouselTitle">
          <div class="sinkers-carousel-header">
            <div class="sinkers-header-titles">
              <span class="eyebrow">🧵 GUIA VISUAL DE LINHAS · MATERIAIS &amp; LÍDERES</span>
              <h2 id="linesCarouselTitle">Quais tipos de linha usar?</h2>
              <p class="sinkers-subtitle">Deslize para os lados para conhecer os 4 materiais essenciais, quando usar cada um, suas principais vantagens e desvantagens.</p>
            </div>
            <div class="sinkers-nav-controls" aria-label="Navegação do carrossel de linhas">
              <button id="linesPrevBtn" class="sinkers-nav-btn" type="button" aria-label="Linha anterior">‹</button>
              <button id="linesNextBtn" class="sinkers-nav-btn" type="button" aria-label="Próxima linha">›</button>
            </div>
          </div>

          <div class="sinkers-carousel-track" id="linesCarouselTrack" role="region" aria-label="Carrossel de tipos de linha">
            <!-- 1. Monofilamento (Nylon) -->
            <article class="line-card">
              <span class="sinker-badge badge-distance">🌊 Clássica &amp; Elástica</span>
              <div class="sinker-img-wrap">
                <img src="./assets/linhas/linha-monofilamento.svg" alt="Linha Monofilamento Nylon" loading="lazy" />
              </div>
              <h3 class="sinker-name">Monofilamento (Nylon)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">QUANDO USAR</strong>
                <p class="sinker-rule-text">Excelente como linha principal para pesca de praia (surfcasting), costeira e represas. Ideal para amortecer as arrancadas e cabeçadas de peixes perto da arrebentação.</p>
              </div>
              <div class="line-tradeoffs-box">
                <div class="tradeoff-row is-pro">
                  <span class="tradeoff-tag">VANTAGENS</span>
                  <p class="tradeoff-text">Alta elasticidade que absorve puxões sem arrebentar, ótimo custo-benefício, flutuabilidade neutra e excelente retenção de nós.</p>
                </div>
                <div class="tradeoff-row is-con">
                  <span class="tradeoff-tag">DESVANTAGENS</span>
                  <p class="tradeoff-text">Possui memória (forma espirais no carretel), resseca com raios UV e tem baixa sensibilidade para toques sutis a longa distância.</p>
                </div>
              </div>
              <div class="sinker-meta-bar">
                <span>🧵 Elasticidade: ~20% a 30%</span>
                <span>🪢 Nós: Alta retenção</span>
              </div>
            </article>

            <!-- 2. Multifilamento (Trançada - Braid) -->
            <article class="line-card">
              <span class="sinker-badge badge-storm">⚡ Sensibilidade Extrema</span>
              <div class="sinker-img-wrap">
                <img src="./assets/linhas/linha-multifilamento.svg" alt="Linha Multifilamento Trançada" loading="lazy" />
              </div>
              <h3 class="sinker-name">Multifilamento (Trançada)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">QUANDO USAR</strong>
                <p class="sinker-rule-text">Ideal para pesca com iscas artificiais, jigging, corrico e arremessos ultra longos. Essencial quando você precisa sentir a menor beliscada na isca a centenas de metros.</p>
              </div>
              <div class="line-tradeoffs-box">
                <div class="tradeoff-row is-pro">
                  <span class="tradeoff-tag">VANTAGENS</span>
                  <p class="tradeoff-text">Zero elasticidade (resposta e fisgada imediatas), diâmetro ultrafino com altíssima tração, não sofre com memória e corta o vento.</p>
                </div>
                <div class="tradeoff-row is-con">
                  <span class="tradeoff-tag">DESVANTAGENS</span>
                  <p class="tradeoff-text">Baixa resistência à abrasão contra pedras, conchas e dentes; custo mais alto e exige nó de emenda com líder de choque.</p>
                </div>
              </div>
              <div class="sinker-meta-bar">
                <span>🧵 Elasticidade: Quase 0%</span>
                <span>🪨 Abrasão: Baixa (exige líder)</span>
              </div>
            </article>

            <!-- 3. Fluorcarbono (Fluorcarbon) -->
            <article class="line-card">
              <span class="sinker-badge badge-sensitive">👻 100% Invisível na Água</span>
              <div class="sinker-img-wrap">
                <img src="./assets/linhas/linha-fluorcarbono.svg" alt="Linha Fluorcarbono Líder" loading="lazy" />
              </div>
              <h3 class="sinker-name">Fluorcarbono (Fluorcarbon)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">QUANDO USAR</strong>
                <p class="sinker-rule-text">Indispensável como líder (arranque/terminal) entre o multifilamento e o anzol, e na confecção de chicotes e pernadas para peixes manhosos e águas claras.</p>
              </div>
              <div class="line-tradeoffs-box">
                <div class="tradeoff-row is-pro">
                  <span class="tradeoff-tag">VANTAGENS</span>
                  <p class="tradeoff-text">Índice de refração quase idêntico ao da água (invisível para o peixe), altíssima resistência ao atrito com pedras/lajes e afunda rápido.</p>
                </div>
                <div class="tradeoff-row is-con">
                  <span class="tradeoff-tag">DESVANTAGENS</span>
                  <p class="tradeoff-text">Linha mais rígida e com maior memória, custo elevado por metro e exige nós bem lubrificados (FG, SF ou Albright) para não queimar.</p>
                </div>
              </div>
              <div class="sinker-meta-bar">
                <span>👁️ Visibilidade: Nula no mar</span>
                <span>🪨 Abrasão: Altíssima</span>
              </div>
            </article>

            <!-- 4. Cabo de Aço (Castor) -->
            <article class="line-card">
              <span class="sinker-badge badge-rocks">⚔️ Anti-Dentes Cortantes</span>
              <div class="sinker-img-wrap">
                <img src="./assets/linhas/cabo-de-aco-castor.svg" alt="Cabo de Aço Castor" loading="lazy" />
              </div>
              <h3 class="sinker-name">Cabo de Aço (Castor)</h3>
              <div class="sinker-rule-callout">
                <strong class="sinker-rule-label">QUANDO USAR</strong>
                <p class="sinker-rule-text">Obrigatório ao pescar predadores com dentes afiados como navalha (Espada, Bicuda, Cavala, Anchova, Traíra e Piranha). Montado nos últimos 15 a 30 cm.</p>
              </div>
              <div class="line-tradeoffs-box">
                <div class="tradeoff-row is-pro">
                  <span class="tradeoff-tag">VANTAGENS</span>
                  <p class="tradeoff-text">100% à prova de dentes cortantes e mordidas serrilhadas, alta resistência a arrancadas explosivas e montagem rápida com luvas (crimpes).</p>
                </div>
                <div class="tradeoff-row is-con">
                  <span class="tradeoff-tag">DESVANTAGENS</span>
                  <p class="tradeoff-text">Totalmente visível na água (espanta peixes manhosos), deixa o nado da isca mais pesado e pode amassar/vincar após grandes capturas.</p>
                </div>
              </div>
              <div class="sinker-meta-bar">
                <span>🦷 Dentição: 100% anti-corte</span>
                <span>📏 Comprimento: 15 a 30 cm</span>
              </div>
            </article>
          </div>
        </section>`;

html = replace(html, tipsGridEndMarker, `</article>\n        </section>\n\n${sinkersCarouselHtml}\n\n${hooksCarouselHtml}\n\n${linesCarouselHtml}\n      </main>`);

// Animated loading overlay + Standalone Footer Partner Banner (antes do <footer>)
const locationLoaderAndFooterBannerHtml = `<div id="locationLoader" class="loc-loader" role="status" aria-live="polite" hidden>
        <div class="loc-loader-card">
          <div class="loc-loader-scene" aria-hidden="true">
            <svg viewBox="0 0 240 120">
              <defs><linearGradient id="locLoaderSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4de1c1" stop-opacity=".55"/><stop offset="1" stop-color="#4de1c1" stop-opacity="0"/></linearGradient></defs>
              <circle class="loc-sun" cx="196" cy="30" r="13"/>
              <path class="loc-line" d="M42 6 Q 90 20 118 58"/>
              <g class="loc-bobber"><circle cx="118" cy="60" r="7"/><path d="M111 60 h14"/></g>
              <g class="loc-fish"><path d="M0 0c8-8 22-10 34-4l9-6-2 12 2 12-9-6C22 14 8 8 0 0z" transform="translate(60 92)"/></g>
              <g class="loc-wave loc-wave-back"><path d="M-240 70 q30-12 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 V120 H-240z"/></g>
              <g class="loc-wave loc-wave-front"><path d="M-240 78 q30-10 60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 t60 0 V120 H-240z"/></g>
            </svg>
          </div>
          <p class="eyebrow">ATUALIZANDO LOCAL DE PESCA</p>
          <strong id="locationLoaderName" class="loc-loader-name">—</strong>
          <ol class="loc-loader-steps">
            <li><span></span>Tábua de maré</li>
            <li><span></span>Vento &amp; ondas</li>
            <li><span></span>Janelas &amp; espécies</li>
          </ol>
          <div class="loc-loader-bar"><span></span></div>
        </div>
      </div>

      <section id="seoCoastalDirectory" class="seo-coastal-section card" aria-labelledby="seoDynamicLocationTitle">
        <div class="seo-coastal-header">
          <div>
            <span class="eyebrow">🌊 DIRETÓRIO DE MARÉS DO BRASIL · INDEXAÇÃO ADAPTATIVA</span>
            <h2 id="seoDynamicLocationTitle">${defaultSeoMeta.heading}</h2>
            <p id="seoDynamicLocationText" class="seo-coastal-summary">${defaultSeoMeta.summaryParagraph}</p>
          </div>
          <span class="seo-live-badge">✓ Dados Marítimos &amp; DHN</span>
        </div>

        <!-- SEO_DYNAMIC_CITY_CONTENT_START --><div id="seoDynamicCityContent">${renderSeoCityDynamicBlocksHtml(defaultSeoMeta)}</div><!-- SEO_DYNAMIC_CITY_CONTENT_END -->

        <div id="seoSiloDirectoryWrap" class="seo-spots-block">
          <h3 class="seo-spots-subtitle">Tábua da Maré nas Principais Praias, Portos e Capitais Costeiras do Brasil (${SEO_COASTAL_LOCATIONS.length} Localidades)</h3>
          ${renderSeoNationalSiloDirectoryHtml('joao-pessoa')}
        </div>
      </section>

      <section class="footer-partner-section" aria-label="Espaço para parceiros e patrocinadores">
        <div class="footer-partner-card card">
          <div class="footer-partner-copy">
            <span class="eyebrow">⚓ ESPAÇO PARA PARCEIROS · SURFCASTING</span>
            <h3>Sua empresa aqui — Anuncie para pescadores de todo o litoral</h3>
            <p>Divulgue sua loja, marca ou serviço de pesca para uma comunidade apaixonada pelo mar. Destaque sua empresa neste espaço e alcance pescadores que consultam a tábua de maré todos os dias.</p>
          </div>
          <div class="footer-partner-action">
            <a class="footer-partner-logo-box" href="https://wa.me/5583988841996?text=Ol%C3%A1!%20Tenho%20interesse%20em%20anunciar%20no%20Mar%C3%A9%20Certa." target="_blank" rel="noreferrer" aria-label="Seu logo aqui — fale conosco">
              <span style="display:flex;align-items:center;justify-content:center;min-width:150px;height:52px;border:1px dashed rgba(77,225,193,.45);border-radius:10px;color:#9bbcc7;font:700 .8rem Manrope,sans-serif;">SEU LOGO AQUI</span>
            </a>
            <a class="partner-cta-btn footer-cta-btn" href="https://wa.me/5583988841996?text=Ol%C3%A1!%20Tenho%20interesse%20em%20anunciar%20no%20Mar%C3%A9%20Certa." target="_blank" rel="noreferrer">
              <span>Quero anunciar ↗</span>
            </a>
          </div>
        </div>
      </section>

      <footer>`;

const oldFooterInnerHtml = `<div class="brand footer-brand">MARÉ <b>CERTA</b></div>
        <p>Dados meteorológicos e marítimos por <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> e DWD.</p>
        <p>Previsões costeiras são estimativas. Consulte avisos locais antes de sair.</p>`;

const enrichedFooterInnerHtml = `<div class="footer-layout">
          <div class="footer-main-grid">
            <!-- Coluna 1: Identidade, Domínio & Confiança -->
            <div class="footer-col footer-brand-col">
              <a class="brand footer-brand" href="./" aria-label="Hora da Maré — início">
                <span class="brand-mark" aria-hidden="true">
                  ${brandLogoSvgHtml}
                </span>
                <span>HORA DA <b>MARÉ</b></span>
              </a>
              <div class="footer-domain-badge"><span class="footer-domain-dot" aria-hidden="true"></span>horadamare.com.br</div>
              <p class="footer-tagline">O aplicativo inteligente do pescador costeiro. Tábua de marés precisa, previsão de janelas de pesca, tabela solunar e comunidade.</p>
              <p class="footer-sources">Dados meteorológicos e marítimos via <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>, DWD e DHN/Marinha do Brasil.</p>
              <p class="footer-compliance-text">Plataforma em conformidade com a <strong>LGPD (Lei 13.709/18)</strong> e as <strong>Políticas para Parceiros e Editores do Google AdSense</strong>.</p>
              <div class="footer-trust-pills">
                <span class="footer-pill"><span class="pill-icon" aria-hidden="true">🔒</span> SSL Seguro</span>
                <span class="footer-pill"><span class="pill-icon" aria-hidden="true">⚖️</span> LGPD</span>
                <span class="footer-pill"><span class="pill-icon" aria-hidden="true">⚓</span> DHN / Marinha</span>
              </div>
            </div>

            <!-- Coluna 2: Recursos de Pesca -->
            <div class="footer-col">
              <span class="footer-col-title">RECURSOS DE PESCA</span>
              <ul class="footer-links-list">
                <li><a href="#windowsB" class="footer-link">Janelas de Pesca (4h)</a></li>
                <li><a href="#solunarPanelContent" class="footer-link">Tabela Solunar &amp; Lua</a></li>
                <li><a href="#sinkersCarousel" class="footer-link">Guia de Chumbadas</a></li>
                <li><a href="#hooksCarousel" class="footer-link">Guia de Anzóis</a></li>
                <li><a href="#linesCarousel" class="footer-link">Guia de Linhas</a></li>
                <li><a href="#speciesCatalogSection" class="footer-link">Catálogo de Espécies</a></li>
              </ul>
            </div>

            <!-- Coluna 3: Comunidade & Pescador PRO -->
            <div class="footer-col">
              <span class="footer-col-title">COMUNIDADE &amp; PRO</span>
              <ul class="footer-links-list">
                <li><a href="#rankingSection" class="footer-link">Ranking dos Pescadores</a></li>
                <li><a href="#rankingSection" class="footer-link">Troféus &amp; Capturas</a></li>
                <li><a href="#sargassumVoteBlock" class="footer-link">Monitor de Sargaço</a></li>
                <li><a href="#proClubBar" class="footer-link">Clube Pescador PRO</a></li>
                <li><a href="https://wa.me/5583988841996?text=Ol%C3%A1!%20Tenho%20interesse%20em%20anunciar%20no%20Hora%20da%20Mar%C3%A9." target="_blank" rel="noreferrer" class="footer-link footer-highlight-link">Anuncie Conosco ↗</a></li>
              </ul>
            </div>

            <!-- Coluna 4: Institucional & LGPD -->
            <div class="footer-col">
              <nav class="footer-legal-nav" aria-label="Informações Institucionais e Jurídicas">
                <span class="footer-col-title">INSTITUCIONAL &amp; LGPD</span>
                <button type="button" class="footer-legal-link" data-open-legal="terms">Termos de Uso do Serviço</button>
                <button type="button" class="footer-legal-link" data-open-legal="privacy">Política de Privacidade (LGPD)</button>
                <button type="button" class="footer-legal-link" data-open-legal="cookies">Diretrizes de Cookies AdSense</button>
                <a href="mailto:privacidade@horadamare.com.br" class="footer-legal-link">Encarregado DPO (Contato) ↗</a>
                <a href="https://wa.me/5583988841996" target="_blank" rel="noreferrer" class="footer-legal-link">📞 Parcerias: (83) 9 8884-1996</a>
              </nav>
            </div>
          </div>

          <!-- Bottom Bar: Copyright & Isenção -->
          <div class="footer-bottom-bar">
            <div class="footer-copyright">
              © 2026 Hora da Maré (<a href="https://horadamare.com.br/">horadamare.com.br</a>) · Todos os direitos reservados.
            </div>
            <div class="footer-disclaimer">
              Previsões costeiras são estimativas informativas. Consulte avisos da Capitania dos Portos e Defesa Civil antes de sair.
            </div>
          </div>
        </div>`;

html = replace(html, '<footer>', locationLoaderAndFooterBannerHtml);
html = replace(html, oldFooterInnerHtml, enrichedFooterInnerHtml);
html = replace(
  html,
  '<p class="location-note">O local escolhido fica salvo neste aparelho.</p>',
  `<p class="location-note">O local escolhido fica salvo neste aparelho.</p>
            <button id="setAsProfileDefaultLocBtn" class="set-profile-loc-btn" type="button" hidden>⚓ Salvar esta praia como padrão no meu perfil</button>`
);

// Inject PRO Club Bar + Community KPIs & Fisherman Achievements into #rankingPanel
const achievementsHtml = `<section id="proClubBar" class="card pro-club-bar" aria-label="Clube Pescador PRO e Assinatura Mercado Pago">
          <div class="pro-club-copy">
            <div class="pro-club-badges">
              <span class="eyebrow">REDE SOCIAL DO PESCADOR · CLUBE PRO</span>
              <span id="proCurrentStatusPill" class="pro-status-pill is-free">🔒 Conta Gratuita (Modo Leitura no Feed)</span>
            </div>
            <h2>Faça parte da nossa família de pescadores e compartilhe seus troféus.</h2>
            <p>Conecte-se com quem ama a pesca costeira: poste fotos dos seus melhores peixes, troque dicas de isca e praia nos comentários, acompanhe amigos de areia e destaque sua jornada com o selo oficial da comunidade.</p>
          </div>
          <div class="pro-club-actions">
            <button id="openProModalBtn" class="primary-button pro-cta-btn" type="button">⚡ Assinar PRO · R$ 8,33/mês</button>
            <button id="openAdminProBtn" class="admin-panel-trigger-btn" type="button">🛡️ Painel Admin: Liberar PRO Grátis</button>
            <button id="proSandboxToggleBtn" class="pro-sandbox-btn" type="button">🧪 Sandbox Local: Simular Assinante PRO Ativo</button>
          </div>
        </section>

        <section id="achievementsSection" class="b-achievements-section" aria-label="Estatísticas e Conquistas">
          <div class="b-stats-strip">
            <article class="b-stat-card card"><span class="eyebrow">PEIXES NA COMUNIDADE</span><strong id="statTotalFish">0</strong><small>Total acumulado no ranking</small></article>
            <article class="b-stat-card card"><span class="eyebrow">RELATOS NO DIÁRIO</span><strong id="statTotalRecords">0</strong><small>Pescarias registradas</small></article>
            <article class="b-stat-card card"><span class="eyebrow">ESPÉCIE EM DESTAQUE</span><strong id="statTopSpecies">—</strong><small>Mais capturada na costa</small></article>
            <article class="b-stat-card card"><span class="eyebrow">MAIOR PESO (TROFÉU)</span><strong id="statMaxWeight">—</strong><small>Recorde informado</small></article>
          </div>
          <div class="card b-badges-panel">
            <div class="card-heading">
              <div><p class="eyebrow">GAMIFICAÇÃO · CONQUISTAS DO PESCADOR</p><h2>Medalhas costeiras (Achievements)</h2></div>
              <p id="badgesSubtitle" class="ranking-count">Registre suas capturas para desbloquear</p>
            </div>
            <div id="badgesGrid" class="b-badges-grid"></div>
          </div>
        </section>`;

html = replace(html, '<div class="ranking-layout">', `${achievementsHtml}\n        <div class="ranking-layout">`);

const rankingSeasonBannerHtml = `<div id="rankingPeriodBar" class="ranking-season-banner" title="Temporada do Mês">
              <div class="ranking-season-banner-inner">
                <div class="ranking-season-left">
                  <div class="ranking-season-eyebrow">
                    <span class="ranking-season-anchor" aria-hidden="true">⚓</span>
                    <span id="rankingSeasonEyebrowText" class="ranking-season-tag">TEMPORADA NÁUTICA DE NOVEMBRO</span>
                    <span id="rankingCurrentMonthName" class="ranking-period-name" hidden>Novembro</span>
                  </div>
                  <h2 id="rankingTitle" class="ranking-season-title">Disputa dos Mestres da Pesca</h2>
                </div>
                <div class="ranking-season-right">
                  <div class="ranking-season-countdown-wrap">
                    <span class="ranking-season-closing-label">Fechamento do Mês</span>
                    <strong id="rankingSeasonDaysLeft" class="ranking-season-days-left">25 dias restantes</strong>
                  </div>
                  <div class="ranking-season-trophy-box" aria-hidden="true" title="Temporada do Mês">
                    🏆
                  </div>
                </div>
              </div>
            </div>
            <div class="ranking-season-rule-bar">
              <div class="ranking-season-rule-text">
                <span aria-hidden="true">💡</span>
                <span>O ranking é <strong>exclusivamente mensal</strong> e recomeça todo dia 1º — novatos e veteranos disputam em igualdade. Suas capturas históricas continuam salvas no seu diário.</span>
              </div>
              <span id="rankingCount" class="ranking-season-slots-tag">5 Vagas no Top 5</span>
            </div>
            <div id="rankingTopPodium" class="ranking-top-podium"></div>`;

html = replace(
  html,
  `<div class="card-heading"><div><p class="eyebrow">TODAS AS CAPTURAS</p><h2 id="rankingTitle">Ranking de pescadores</h2></div><span id="rankingCount" class="ranking-count">0 participantes</span></div>`,
  rankingSeasonBannerHtml
);

// Add Quick Species Chips AND Trophy Photo Upload (1 Photo per Capture + WebP Compression for S3) to #captureForm
html = replace(html, '<label>Peixe / espécie<input name="species" required maxlength="60" placeholder="Ex.: Robalo" /></label>', `<label>Peixe / espécie<input name="species" required maxlength="60" placeholder="Ex.: Robalo" /></label>
              <div id="quickSpeciesBar" class="quick-species-bar" role="group" aria-label="Escolha rápida de espécie">
                <button type="button" data-species="Pampo">Pampo</button>
                <button type="button" data-species="Betara">Betara</button>
                <button type="button" data-species="Robalo">Robalo</button>
                <button type="button" data-species="Corvina">Corvina</button>
                <button type="button" data-species="Xaréu">Xaréu</button>
                <button type="button" data-species="Sargo">Sargo</button>
                <button type="button" data-species="Bagre">Bagre</button>
              </div>`);

const trophyPhotoUploadFieldHtml = `<label>Comentário / relato da captura (opcional)
                <textarea id="captureCommentInput" name="captureComment" rows="2" maxlength="300" placeholder="Conte como foi a pescaria: isca usada, maré, distância do arremesso ou detalhe especial…"></textarea>
              </label>
              <div class="trophy-upload-box">
                <div class="trophy-upload-top">
                  <span>📸 Foto do seu troféu</span>
                  <span id="photoProLockBadge" class="photo-pro-badge locked">🔒 Recurso da Família PRO</span>
                </div>
                <input id="capturePhotoInput" type="file" accept="image/jpeg,image/png,image/webp" hidden />
                <button id="capturePhotoTriggerBtn" class="trophy-upload-btn" type="button">
                  <span>Selecionar ou Tirar Foto do Peixe</span>
                  <small>Mostre seu troféu para toda a nossa família de pescadores</small>
                </button>
                <div id="capturePhotoPreviewWrap" class="trophy-photo-preview" hidden>
                  <img id="capturePhotoPreviewImg" src="" alt="Prévia da foto do troféu" />
                  <button id="removeCapturePhotoBtn" class="text-button is-danger-text" type="button">🗑️ Apagar foto da captura</button>
                </div>
                <small id="capturePhotoStatus" class="photo-compression-status">Compartilhe a foto da sua pescaria com a comunidade</small>
              </div>
              <div class="capture-form-actions-row">
                <button class="primary-button" type="submit">Salvar captura</button>
                <button id="deleteCaptureInEditBtn" class="text-button is-danger-text delete-capture-edit-btn" type="button" hidden>🗑️ Apagar esta publicação</button>
              </div>`;

html = replace(html, '<button class="primary-button" type="submit">Salvar captura</button>', trophyPhotoUploadFieldHtml);
html = replace(html, '<button id="cancelCaptureEdit" class="text-button" type="button" hidden>Cancelar edição</button>', '<button id="cancelCaptureEdit" class="text-button" type="button" hidden>Cancelar edição</button>');

// Mobile-only trigger buttons for Capture Form & Personal Diary (hidden on desktop via CSS)
html = replace(
  html,
  '<section class="card capture-card" aria-labelledby="captureTitle">',
  `<section class="card capture-card" aria-labelledby="captureTitle">
            <button id="mobileOpenCaptureBtn" class="mobile-only-capture-trigger" type="button" aria-expanded="false" aria-controls="captureForm">
              <span class="mobile-capture-trigger-icon" aria-hidden="true">📸</span>
              <span class="mobile-capture-trigger-copy">
                <strong>Enviar foto</strong>
                <small id="mobileCaptureProHint">🔒 Foto no Feed · Recurso Clube PRO</small>
              </span>
              <span class="mobile-capture-trigger-arrow" aria-hidden="true">＋</span>
            </button>
            <button id="mobileCloseCaptureBtn" class="mobile-only-capture-close" type="button" aria-label="Fechar registro de captura">✕ Ocultar</button>`
);

html = replace(html, '<section id="myCapturesSection"', `<section class="b-capture-filters card" aria-labelledby="captureFiltersTitle"><div><p class="eyebrow">SEU DIÁRIO, MAIS PERTO</p><h2 id="captureFiltersTitle">Procure amigos de pesca e veja troféus</h2></div><form id="captureFilterForm"><label>Espécie<input id="filterSpecies" type="search" placeholder="Ex.: pampo" autocomplete="off"></label><label>Local<div class="autocomplete-wrapper"><input id="filterLocation" type="search" placeholder="Ex.: Intermares, Santos..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" /><div id="filterLocationResults" class="ext-loc-dropdown" hidden role="listbox"></div></div></label><label>De<input id="filterFrom" type="date"></label><label>Até<input id="filterTo" type="date"></label><button id="clearCaptureFilters" type="button">Limpar filtros</button></form><p id="captureFilterResult" role="status">Carregando o feed social…</p></section>\n        <section id="myCapturesSection"`);

html = replace(
  html,
  '<div class="card-heading"><div><p class="eyebrow">SEU DIÁRIO</p><h2 id="myCapturesTitle">Minhas capturas</h2></div></div>',
  `<button id="mobileToggleDiaryBtn" class="mobile-only-diary-trigger" type="button" aria-expanded="false" aria-controls="myCaptures">
            <span class="mobile-diary-trigger-left">
              <span class="mobile-diary-trigger-icon" aria-hidden="true">📓</span>
              <span class="mobile-diary-trigger-copy">
                <span class="eyebrow">SEU DIÁRIO</span>
                <strong id="mobileDiaryBtnLabel">Visualizar minhas capturas</strong>
              </span>
            </span>
            <span class="mobile-diary-trigger-chevron" aria-hidden="true">▾</span>
          </button>
          <div class="card-heading"><div><p class="eyebrow">SEU DIÁRIO</p><h2 id="myCapturesTitle">Minhas capturas</h2></div></div>`
);

html = replace(html, '<p class="eyebrow">DIÁRIO DA COMUNIDADE</p><h2 id="catchesTitle">Capturas recentes</h2>', '<p class="eyebrow">FEED SOCIAL DA COMUNIDADE · TROFÉUS, RESPOSTAS & SEGUIDORES</p><h2 id="catchesTitle">Feed de capturas & troféus</h2>');

const coastalDatalistHtml = `<datalist id="coastalSpotsDatalist">
  <option value="Praia do Bessa · João Pessoa, PB"></option>
  <option value="Intermares · Cabedelo, PB"></option>
  <option value="Santos · São Paulo, SP"></option>
  <option value="Ubatuba · São Paulo, SP"></option>
  <option value="Guarujá · São Paulo, SP"></option>
  <option value="São Sebastião · São Paulo, SP"></option>
  <option value="Ilhabela · São Paulo, SP"></option>
  <option value="Praia Grande · São Paulo, SP"></option>
  <option value="Bertioga · São Paulo, SP"></option>
  <option value="Copacabana · Rio de Janeiro, RJ"></option>
  <option value="Arraial do Cabo · Rio de Janeiro, RJ"></option>
  <option value="Búzios · Rio de Janeiro, RJ"></option>
  <option value="Angra dos Reis · Rio de Janeiro, RJ"></option>
  <option value="Niterói · Rio de Janeiro, RJ"></option>
  <option value="Recife · Pernambuco, PE"></option>
  <option value="Porto de Galinhas · Pernambuco, PE"></option>
  <option value="Fernando de Noronha · Pernambuco, PE"></option>
  <option value="Salvador · Bahia, BA"></option>
  <option value="Ilhéus · Bahia, BA"></option>
  <option value="Porto Seguro · Bahia, BA"></option>
  <option value="Florianópolis · Santa Catarina, SC"></option>
  <option value="Balneário Camboriú · Santa Catarina, SC"></option>
  <option value="Itajaí · Santa Catarina, SC"></option>
  <option value="Natal · Rio Grande do Norte, RN"></option>
  <option value="Pipa · Rio Grande do Norte, RN"></option>
  <option value="Fortaleza · Ceará, CE"></option>
  <option value="Vitória · Espírito Santo, ES"></option>
  <option value="Vila Velha · Espírito Santo, ES"></option>
  <option value="Guarapari · Espírito Santo, ES"></option>
  <option value="Maceió · Alagoas, AL"></option>
  <option value="Maragogi · Alagoas, AL"></option>
</datalist>`;

html = replace(html, '<label>Local<input name="location" maxlength="100" required placeholder="Praia, rio ou cidade" /></label>', `<label>Local<input name="location" list="coastalSpotsDatalist" maxlength="100" required placeholder="Praia, rio ou cidade (busque a praia)" /></label>${coastalDatalistHtml}`);

// Aba Torneios Privados entre Seguidores (Zero Chat / Link de WhatsApp Integrado)
const defaultTournaments = [];

const tournamentsInitialHtml = renderTournamentsMainView({
  activeTournaments: defaultTournaments,
  selectedTournament: null,
  leaderboard: [],
  activeFilter: 'active',
  isPro: false,
  selectedLocation: 'all',
  availableLocations: []
});

const tournamentsPanelHtml = `\n\n      <!-- Aba Torneios Privados entre Seguidores (Zero Chat / Link de WhatsApp Integrado) -->
      <main id="tournamentsPanel" role="tabpanel" aria-labelledby="tournamentsTab" hidden>
        <div id="tournamentsContainer">
          ${tournamentsInitialHtml}
        </div>
      </main>`;

html = replace(html, '</section>\n      </main>\n\n      <dialog id="accountDialog"', `</section>\n      </main>${tournamentsPanelHtml}\n\n      <dialog id="accountDialog"`);

// Upgrade #accountProfile inside #accountDialog into a Complete Fisherman Profile
const richAccountProfileHtml = `<div id="accountProfile" class="rich-account-profile" hidden>
          <div id="myRichProfileContainer" class="my-rich-profile">
            <div class="my-profile-header-card">
              <div class="my-profile-avatar-col">
                <div id="myProfileAvatarPreview" class="my-profile-avatar-box">
                  <span class="my-profile-avatar-initials">P</span>
                </div>
                <input id="myProfileAvatarInput" type="file" accept="image/jpeg,image/png,image/webp" hidden />
                <button id="myProfileAvatarBtn" class="profile-avatar-upload-btn" type="button">📷 Foto do perfil</button>
              </div>
              <div class="my-profile-main-info">
                <p class="eyebrow">PERFIL DO PESCADOR · SUA CONTA</p>
                <div class="my-profile-title-row">
                  <h2 id="profileName"></h2>
                  <span id="myProfileProBadge" class="free-member-badge">🔒 GRATUITO</span>
                </div>
                <div class="my-profile-email-row">
                  <p id="profileEmail" class="my-profile-email"></p>
                  <span id="profileEmailVerifiedBadge" class="email-status-badge verified" hidden>✓ E-mail verificado</span>
                  <span id="profileEmailUnverifiedBadge" class="email-status-badge unverified" hidden>⚠️ Não verificado</span>
                  <button id="resendEmailVerificationBtn" class="resend-verification-btn" type="button" hidden>Reenviar link</button>
                </div>
                <p id="resendVerificationMsg" class="verification-toast-msg" hidden></p>
                <div class="my-profile-loc-container">
                  <p id="myProfileLocationBadge" class="my-profile-loc">📍 Adicione sua localidade abaixo</p>
                  <button type="button" id="myProfileForecastLinkBtn" class="profile-loc-link-btn" title="Abrir previsão da praia no Início" hidden>🎣 Ver previsão no Início</button>
                </div>
                <p id="myProfileBioLine" class="my-profile-bio">🏆 Destaque suas maiores conquistas na pesca.</p>
                <div id="myProfileSocialLinksBar" class="fisher-profile-socials" hidden></div>
              </div>
            </div>

            <div class="fisher-profile-stats-bar">
              <div class="profile-stat-box">
                <strong id="myProfileFollowersCount">0</strong>
                <span>Seguidores</span>
              </div>
              <div class="profile-stat-box">
                <strong id="myProfileFollowingCount">0</strong>
                <span>Seguindo</span>
              </div>
              <div class="profile-stat-box">
                <strong id="myProfileMedalsCount">0 / 6</strong>
                <span>Medalhas Costeiras</span>
              </div>
              <div class="profile-stat-box">
                <strong id="myProfileBestWeight">—</strong>
                <span>Maior Troféu</span>
              </div>
            </div>

            <details class="profile-edit-accordion" open>
              <summary>✏️ Editar Perfil, Localidade, Redes Sociais &amp; Telefone</summary>
              <form id="extendedProfileForm" class="extended-profile-form" autocomplete="off">
                <div class="form-grid">
                  <label>Nome público
                    <input name="extDisplayName" maxlength="40" minlength="2" required placeholder="Seu nome no ranking e feed" />
                  </label>
                  <div class="form-group-loc">
                    <label for="extLocationInput">Localidade (Cidade / Praia principal)
                      <div class="input-with-action-row">
                        <div class="autocomplete-wrapper">
                          <input name="extLocation" id="extLocationInput" type="search" maxlength="80" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" data-form-type="other" placeholder="Digite para buscar praia ou cidade (Ex.: Santos, Bessa, Ubatuba...)" />
                          <div id="extLocationResults" class="ext-loc-dropdown" hidden role="listbox"></div>
                        </div>
                        <button type="button" id="extUseForecastLocBtn" class="ext-loc-preset-btn" title="Preencher com o local atual selecionado na Previsão">📍 Praia Atual</button>
                      </div>
                    </label>
                    <label class="ext-sync-checkbox">
                      <input type="checkbox" id="extSyncForecastCheckbox" name="syncWithForecast" checked />
                      <span>⚓ Vincular como local padrão de pesca na tela inicial</span>
                    </label>
                  </div>
                </div>
                <label>Maiores conquistas / Bio do pescador
                  <input name="extBio" maxlength="160" placeholder="Ex.: Robalo de 4,5 kg no 2º valão · Surfcasting" />
                </label>
                <div class="form-grid">
                  <label>Instagram (opcional)
                    <input name="extInstagram" maxlength="60" placeholder="Ex.: @seu_instagram" />
                  </label>
                  <label>YouTube / TikTok / Outra rede (opcional)
                    <input name="extSocial2" maxlength="60" placeholder="Ex.: @seucanal" />
                  </label>
                </div>
                <label>Telefone / WhatsApp (opcional do perfil)
                  <input name="extPhone" type="tel" maxlength="25" placeholder="Ex.: (83) 99999-9999 (opcional)" />
                </label>
                <div class="extended-profile-actions">
                  <button class="primary-button" type="submit">💾 Salvar dados do perfil</button>
                  <span id="extendedProfileSavedMsg" class="profile-saved-pill" hidden>✓ Perfil atualizado!</span>
                </div>
              </form>
            </details>

            <section class="profile-section-block">
              <div class="profile-section-head">
                <h3>🏆 Maiores Conquistas &amp; Medalhas Costeiras (Achievements)</h3>
              </div>
              <div id="myProfileAchievementsSummary" class="profile-records-row"></div>
              <div id="myProfileMedalsList" class="profile-medals-strip"></div>
            </section>

            <section class="profile-section-block">
              <div class="profile-section-head">
                <div>
                  <h3>📸 Galeria das Fotos Postadas &amp; Troféus</h3>
                  <small id="myProfileGalleryCount" class="profile-gallery-count">0 foto(s)</small>
                </div>
                <div>
                  <input id="myProfileTrophyInput" type="file" accept="image/jpeg,image/png,image/webp" hidden />
                  <button id="addProfileTrophyBtn" class="secondary-share-btn profile-add-trophy-btn" type="button">➕ Adicionar foto de troféu</button>
                </div>
              </div>
              <div id="myProfileGalleryGrid" class="profile-gallery-grid"></div>
            </section>
          </div>

          <form id="profileForm" hidden><label>Nome público<input name="displayName" required minlength="2" maxlength="40" autocomplete="nickname" /></label><button class="primary-button" type="submit">Concluir perfil</button></form>
          <p id="profileStatus" class="form-message" role="status"></p>

          <!-- Zona de Perigo / Privacidade & LGPD (Art. 18) -->
          <details id="dangerZoneAccordion" class="profile-danger-zone-details">
            <summary class="danger-zone-summary">🛡️ Privacidade, LGPD &amp; Exclusão de Conta</summary>
            <div class="danger-zone-card">
              <div class="danger-zone-header">
                <span class="danger-zone-badge">ZONA DE PERIGO · LGPD ART. 18</span>
                <h4>Exclusão Definitiva de Conta e Fotos</h4>
              </div>
              <p class="danger-zone-desc">
                Em conformidade com a Lei Geral de Proteção de Dados (LGPD), você pode solicitar a eliminação definitiva de todos os seus dados pessoais, histórico de capturas e fotos armazenadas nos servidores (Firebase e AWS S3).
              </p>
              <div class="danger-zone-contract-notice">
                ⚠️ <strong>Aviso sobre o plano anual:</strong> A exclusão apaga imediatamente seu acesso à plataforma. Por se tratar de um <b>pagamento único anual parcelado no cartão de crédito</b>, a exclusão da conta não cancela nem estorna as parcelas restantes da anuidade junto à sua operadora de cartão de crédito.
              </div>
              <button type="button" id="triggerDeleteAccountBtn" class="danger-delete-account-trigger-btn">
                🗑️ Excluir minha conta e todos os dados
              </button>
            </div>
          </details>

          <div class="account-bottom-actions">
            <button id="openAdminFromAccountBtn" class="admin-panel-trigger-btn" type="button">🛡️ Painel Admin: Selecionar Pessoas PRO Sem Pagar</button>
            <button id="logoutButton" class="text-button logout-outline-btn" type="button">Sair da conta</button>
          </div>
        </div>`;

html = html.replace(/<div id="accountProfile" hidden>[\s\S]*?<\/div>/, richAccountProfileHtml);

const enhancedAuthFormHtml = `<form id="authForm">
            <label id="nameField" hidden>Nome público<input name="displayName" maxlength="40" minlength="2" autocomplete="nickname" /></label>
            <label>E-mail<input name="email" type="email" required autocomplete="email" /></label>
            <label>Senha<input name="password" type="password" minlength="6" required autocomplete="current-password" /></label>
            <label id="confirmPasswordField" hidden>Confirmar senha<input name="confirmPassword" type="password" minlength="6" autocomplete="new-password" placeholder="Repita a senha para confirmar" /></label>
            <button id="authSubmit" class="primary-button" type="submit">Entrar</button>
            <div class="auth-social-wrap">
              <div class="auth-divider-line"><span>ou continue com</span></div>
              <button id="googleAuthBtn" class="google-auth-btn" type="button">
                <svg class="google-svg-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                </svg>
                <span id="googleAuthBtnText">Entrar com Google</span>
              </button>
            </div>
          </form>`;

html = replace(html, '<form id="authForm"><label id="nameField" hidden>Nome público<input name="displayName" maxlength="40" minlength="2" autocomplete="nickname" /></label><label>E-mail<input name="email" type="email" required autocomplete="email" /></label><label>Senha<input name="password" type="password" minlength="6" required autocomplete="current-password" /></label><button id="authSubmit" class="primary-button" type="submit">Entrar</button></form>', enhancedAuthFormHtml);

html = replace(
  html,
  '<div id="authForms"><p class="eyebrow">SUA CONTA</p>',
  '<div id="authForms">\n        <div id="authFormsMain">\n          <p class="eyebrow">SUA CONTA</p>'
);

const passwordResetViewHtml = `        <div class="auth-extra-links">
            <button id="resetPassword" class="text-button forgot-pwd-link" type="button">Esqueci minha senha</button>
          </div>
        </div>

        <!-- MODO RECUPERAÇÃO DE SENHA DEDICADO -->
        <div id="authPasswordResetView" class="auth-reset-view" hidden>
          <div class="auth-reset-header">
            <span class="eyebrow">🔑 RECUPERAÇÃO DE ACESSO · MARÉ CERTA</span>
            <h2 class="auth-reset-title">Redefinir sua senha</h2>
            <p class="auth-reset-desc">Informe o e-mail cadastrado na sua conta. Enviaremos um link seguro para você definir uma nova senha.</p>
          </div>

          <form id="customPasswordResetForm" class="auth-reset-form">
            <label>
              <span>E-mail cadastrado</span>
              <input id="customResetEmail" type="email" required placeholder="seu-email@exemplo.com" autocomplete="email" />
            </label>
            <button id="customResetSubmitBtn" class="primary-button reset-submit-btn" type="submit">
              <span>Enviar link de redefinição ✉️</span>
            </button>
          </form>

          <div id="resetSuccessCallout" class="auth-success-callout" hidden>
            <span class="callout-icon" aria-hidden="true">✓</span>
            <div>
              <strong>Link enviado com sucesso!</strong>
              <p id="resetSuccessText">Verifique sua caixa de entrada (e a pasta de spam) para cadastrar sua nova senha.</p>
            </div>
          </div>

          <p id="resetErrorMessage" class="form-message" role="status"></p>

          <button id="backToLoginBtn" class="text-button back-to-login-btn" type="button">
            ← Voltar para o login
          </button>
        </div>`;

html = replace(
  html,
  '<button id="resetPassword" class="text-button" type="button">Esqueci minha senha</button>',
  passwordResetViewHtml
);

// Add Fisherman Public Profile Dialog, Shareable Trophy Card Dialog AND Mercado Pago PRO Paywall Dialog right after #accountDialog
const shareAndPaywallDialogsHtml = `\n      <dialog id="fisherProfileDialog" class="account-dialog fisher-profile-dialog" aria-labelledby="fisherProfileTitle">
        <button id="closeFisherProfile" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <p class="eyebrow">PERFIL DO PESCADOR · COMUNIDADE MARÉ CERTA</p>
        <div id="fisherProfileBody" class="fisher-profile-body"></div>
      </dialog>

      <dialog id="shareCardDialog" class="account-dialog share-card-dialog" aria-labelledby="shareCardTitle">
        <button id="closeShareCard" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <p class="eyebrow">TROFÉU DIGITAL · STORIES & WHATSAPP</p>
        <h2 id="shareCardTitle">Compartilhar captura</h2>
        <div class="trophy-canvas-wrap">
          <canvas id="trophyCanvas" width="1080" height="1350" aria-label="Cartão visual da captura"></canvas>
        </div>
        <div class="share-dialog-actions">
          <button id="nativeShareTrophyBtn" class="primary-button whatsapp-share-btn" type="button">🟢 Compartilhar no WhatsApp</button>
          <button id="downloadTrophyBtn" class="secondary-share-btn" type="button">⬇ Baixar Imagem</button>
        </div>
      </dialog>

      <dialog id="proPaywallDialog" class="account-dialog pro-paywall-dialog" aria-labelledby="proPaywallTitle">
        <button id="closeProPaywall" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="pro-paywall-head">
          <span class="pro-crown-pill">👑 CLUBE PESCADOR PRO · MERCADO PAGO</span>
          <h2 id="proPaywallTitle">Faça parte da elite da pesca costeira.</h2>
          <p id="proPaywallReason" class="pro-paywall-reason">Desbloqueie fotos de troféus, comentários no feed, seguidores e o selo Pescador PRO.</p>
        </div>

        <ul class="pro-benefits-list">
          <li>📸 <strong>Fotos dos seus Troféus:</strong> Compartilhe suas capturas em foto para inspirar toda a nossa família de pescadores.</li>
          <li>⚓ <strong>Consultor de Equipamento Sugerido:</strong> Recomendação dinâmica de chumbada, chicote e linha conforme ondas e vento do dia.</li>
          <li>🦐 <strong>Filtragem de Espécies por Iscas:</strong> Descubra na hora quais peixes batem em Camarão, Tatuíra, Corrupto, Sardinha ou Artificial.</li>
          <li>💬 <strong>Resenha &amp; Dicas nos Posts:</strong> Troque experiências, pergunte sobre iscas e praias e comente nos troféus dos amigos.</li>
          <li>➕ <strong>Seguir Pescadores &amp; Conquistas:</strong> Acompanhe amigos de pesca de praia e exiba suas medalhas no topo do feed.</li>
          <li>👑 <strong>Selo Oficial PRO:</strong> Destaque dourado de apoiador ao lado do seu nome no Ranking e nos relatos.</li>
        </ul>

        <div class="pro-plans-grid" role="group" aria-label="Escolha seu plano Mercado Pago">
          <button type="button" class="pro-plan-card selected" data-pro-plan-select="annual" aria-pressed="true">
            <span class="pro-plan-ribbon">MAIS ESCOLHIDO · 44% DE DESCONTO</span>
            <h3>Plano Anual</h3>
            <div class="pro-plan-price">
              <strong>R$ 8,33</strong>
              <span>/ mês</span>
            </div>
            <small>Cobrado R$ 99,90 / ano via PIX ou Cartão no Mercado Pago</small>
          </button>

          <button type="button" class="pro-plan-card" data-pro-plan-select="monthly" aria-pressed="false">
            <span class="pro-plan-ribbon secondary">SEM FIDELIDADE</span>
            <h3>Plano Mensal</h3>
            <div class="pro-plan-price">
              <strong>R$ 14,90</strong>
              <span>/ mês</span>
            </div>
            <small>Cobrança mensal avulsa via PIX ou Cartão no Mercado Pago</small>
          </button>
        </div>

        <div class="pro-checkout-actions">
          <button id="mpCheckoutApproveBtn" class="mp-custom-checkout-btn" type="button" aria-label="Pague com Mercado Pago">
            <span class="mp-btn-action-label" id="mpBtnActionLabel">Pague com</span>
            <span class="mp-btn-brand-pill">
              <img src="./assets/mercado-pago-logo.png" alt="Mercado Pago" class="mp-btn-brand-img" />
            </span>
          </button>
          <div id="mpSelectedPlanSummary" class="mp-selected-plan-summary">
            Plano Anual selecionado: <strong>R$ 8,33/mês</strong> (R$ 99,90/ano via PIX ou Cartão em até 12x)
          </div>
        </div>
      </dialog>

      <!-- Dialog de Enquadramento e Zoom de Imagens (Cropper) -->
      <dialog id="imageCropperDialog" class="account-dialog image-cropper-dialog" aria-labelledby="cropperTitle">
        <button id="closeImageCropperBtn" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="cropper-head">
          <span class="compliance-badge">✂️ ENQUADRAMENTO &amp; ZOOM</span>
          <h2 id="cropperTitle">Ajustar e Enquadrar Foto</h2>
          <p id="cropperSubtitle" class="cropper-subtitle">Enquadramento 100% proporcional ao post. Use o zoom e arraste para posicionar o peixe perfeitamente.</p>
        </div>

        <div class="cropper-viewport-wrap">
          <div id="cropperViewport" class="cropper-viewport" role="region" aria-label="Área de corte da imagem">
            <img id="cropperImg" class="cropper-img" alt="Foto para ajuste" draggable="false" />
            <div id="cropperMask" class="cropper-mask is-rect" data-ratio="post">
              <div class="cropper-grid-lines">
                <span class="grid-line-h h1"></span>
                <span class="grid-line-h h2"></span>
                <span class="grid-line-v v1"></span>
                <span class="grid-line-v v2"></span>
              </div>
            </div>
          </div>
          <div class="cropper-drag-hint"><span>✥ Arraste para mover · Use a roda do mouse ou o controle abaixo para zoom</span></div>
        </div>

        <div class="cropper-controls-bar">
          <div class="cropper-zoom-row">
            <span class="zoom-label">🔍 Zoom:</span>
            <button type="button" id="cropperZoomOutBtn" class="cropper-tool-btn" title="Diminuir zoom" aria-label="Diminuir zoom">−</button>
            <input type="range" id="cropperZoomRange" min="0.7" max="3.5" step="0.02" value="1" aria-label="Nível de zoom da imagem" />
            <button type="button" id="cropperZoomInBtn" class="cropper-tool-btn" title="Aumentar zoom" aria-label="Aumentar zoom">+</button>
            <span id="cropperZoomValue" class="zoom-val-badge">1.0x</span>
          </div>

          <div class="cropper-extra-tools">
            <div id="cropperRatioOptions" class="cropper-ratio-group" hidden>
              <span class="ratio-label">Formato:</span>
              <button type="button" class="cropper-ratio-btn active" data-cropper-ratio="post" aria-pressed="true">📸 Encaixe no Post (100%)</button>
              <button type="button" class="cropper-ratio-btn" data-cropper-ratio="1:1" aria-pressed="false">1:1 Quadrado</button>
            </div>
            <button type="button" id="cropperRotateBtn" class="cropper-tool-btn cropper-rotate-btn" title="Girar 90 graus">↷ Girar 90°</button>
            <button type="button" id="cropperResetBtn" class="cropper-tool-btn cropper-reset-btn" title="Centralizar foto">↺ Centralizar</button>
          </div>
        </div>

        <div class="cropper-actions-footer">
          <button type="button" id="cropperCancelBtn" class="text-button">Cancelar</button>
          <button type="button" id="cropperApplyBtn" class="primary-button cropper-apply-btn">✓ Confirmar e Aplicar Foto</button>
        </div>
      </dialog>

      <!-- Dialog de Confirmação de Exclusão Definitiva de Conta (LGPD Art. 18 / Design Partners UX) -->
      <dialog id="deleteAccountConfirmDialog" class="account-dialog danger-confirm-modal" aria-labelledby="deleteAccountModalTitle">
        <div class="danger-modal-box">
          <div class="danger-modal-header">
            <span class="danger-modal-icon" aria-hidden="true">⚠️</span>
            <div class="danger-modal-title-group">
              <span class="compliance-badge danger-badge">ZONA DE PERIGO · AÇÃO IRREVERSÍVEL</span>
              <h2 id="deleteAccountModalTitle">Excluir Conta e Dados Permanentemente</h2>
            </div>
          </div>
          <div class="danger-modal-body">
            <p class="danger-modal-lead">Ao confirmar a exclusão, todos os seus dados serão apagados definitivamente em conformidade com o <strong>Art. 18 da LGPD</strong>:</p>
            <ul class="danger-impact-list">
              <li>❌ <strong>Fotos no AWS S3:</strong> Todas as fotos de troféus e foto de perfil serão expurgadas do servidor.</li>
              <li>❌ <strong>Ranking dos Pescadores:</strong> Suas capturas e participações no ranking serão excluídas.</li>
              <li>❌ <strong>Perfil e Diário de Pesca:</strong> Biografia, localidade e relatos serão removidos do Firebase.</li>
              <li>❌ <strong>Credenciais de Login:</strong> Sua conta e senhas serão eliminadas.</li>
              <li>⚠️ <strong>Contrato da Anuidade:</strong> Por ser um pagamento único anual parcelado no cartão, a exclusão não cancela nem estorna as parcelas restantes junto à sua operadora de cartão de crédito.</li>
            </ul>

            <div class="danger-confirm-field-box">
              <label for="deleteAccountConfirmInput">
                Para confirmar, digite a palavra <strong class="danger-keyword">EXCLUIR</strong> em letras maiúsculas:
              </label>
              <input id="deleteAccountConfirmInput" type="text" class="danger-text-input" placeholder="EXCLUIR" autocomplete="off" autocapitalize="characters" spellcheck="false" />
            </div>

            <div id="deleteAccountPasswordStep" class="danger-password-step" hidden>
              <label for="deleteAccountPasswordInput">
                Sua senha atual (para reautenticação):
              </label>
              <input id="deleteAccountPasswordInput" type="password" class="danger-text-input" placeholder="Sua senha de login" autocomplete="current-password" />
            </div>

            <p id="deleteAccountStatusMsg" class="delete-account-status-msg" hidden></p>
          </div>
          <div class="danger-modal-footer">
            <button type="button" id="confirmDeleteAccountBtn" class="danger-action-btn" disabled>
              🗑️ Sim, excluir permanentemente
            </button>
            <button type="button" id="cancelDeleteAccountBtn" class="text-button danger-cancel-btn">
              Cancelar e manter minha conta
            </button>
          </div>
        </div>
      </dialog>

      <!-- Dialog de Termos de Uso -->
      <dialog id="termsDialog" class="account-dialog legal-dialog" aria-labelledby="termsDialogTitle">
        <button id="closeTermsDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="legal-dialog-head">
          <span class="compliance-badge">DOCUMENTO OFICIAL · MARÉ CERTA</span>
          <h2 id="termsDialogTitle">Termos de Uso do Serviço</h2>
          <p class="legal-dialog-meta">Última atualização: Outubro de 2026 · Válido para a plataforma web e aplicativo PWA.</p>
        </div>
        <div class="legal-dialog-content">
          <section>
            <h3>1. Aceitação dos Termos</h3>
            <p>Ao acessar, navegar ou utilizar a plataforma Maré Certa, você concorda expressamente com as disposições destes Termos de Uso e com a nossa Política de Privacidade. Caso não concorde com qualquer termo, recomendamos não utilizar os serviços.</p>
          </section>

          <section>
            <h3>2. Natureza Informativa e Estimativa das Previsões</h3>
            <p>O Maré Certa é uma ferramenta digital desenvolvida para auxiliar pescadores amadores e esportivos no planejamento de suas jornadas de pesca costeira e surfcasting. As informações de tábuas de maré, alturas de preamar e baixa-mar, períodos solunares, ventos, ondas e janelas de pesca baseiam-se em modelos matemáticos e dados públicos (como Marinha do Brasil/DHN, Open-Meteo e DWD).</p>
            <p class="legal-callout"><strong>Atenção à Segurança:</strong> Todas as previsões são estimativas e não substituem avisos de ressaca da Capitania dos Portos, da Defesa Civil ou a observação direta das condições reais do mar. A segurança na beira da praia, costão ou em embarcações é de exclusiva responsabilidade de cada pescador.</p>
          </section>

          <section>
            <h3>3. Diário de Capturas e Diretrizes da Comunidade</h3>
            <p>A comunidade Maré Certa promove a pesca esportiva consciente. Ao registrar pescarias e compartilhar troféus, o usuário compromete-se a:</p>
            <ul>
              <li>Fornecer informações verídicas sobre espécies, datas, locais e pesos informados;</li>
              <li>Respeitar integralmente a legislação ambiental brasileira (Lei nº 9.605/98), os períodos de defeso vigentes e os tamanhos mínimos de captura estipulados pelo IBAMA e Ministério da Pesca e Aquicultura;</li>
              <li>Não publicar imagens contendo violência gratuita contra animais, descarte inadequado de lixo na praia ou condutas predatórias;</li>
              <li>Manter postura respeitosa nos comentários dos posts, sendo vedado qualquer conteúdo de assédio, preconceito, ódio ou publicidade não autorizada (spam).</li>
            </ul>
            <p>A moderação reserva-se o direito de remover registros e comentários incompatíveis com estas diretrizes e suspender contas reincidentes.</p>
          </section>

          <section>
            <h3>4. Propriedade Intelectual e Licença de Imagens</h3>
            <p>Todo o design, algoritmo das janelas de pesca, marcas e identidade visual pertencem ao Maré Certa. O pescador mantém todos os direitos autorais sobre as fotografias de capturas que enviar, concedendo à plataforma uma licença não exclusiva, gratuita e mundial para exibi-las no Feed da Comunidade, na Galeria de Troféus e nos Cards de Histórias gerados para redes sociais.</p>
            <p><strong>Torneios Privados (Retenção de 7 dias):</strong> Em conformidade com o princípio da minimização de dados da LGPD, torneios privados encerrados permanecem disponíveis por <strong>7 (sete) dias</strong> após a data de término para conferência do pódio; após esse prazo, o registro do torneio e as fotos enviadas exclusivamente para aquela disputa são excluídos automaticamente do banco de dados e do armazenamento em nuvem, preservando-se apenas registros mínimos de auditoria e acesso previstos em lei (Marco Civil da Internet, Art. 15).</p>
          </section>

          <section>
            <h3>5. Publicidade, Google AdSense e Clube PRO</h3>
            <p>A gratuidade da consulta de marés e das funcionalidades essenciais é viabilizada pela veiculação de anúncios publicitários em parceria com o <strong>Google AdSense</strong>. Ao utilizar a versão gratuita, você reconhece e aceita a exibição desses anúncios. Assinantes do Clube Pescador PRO contam com recursos sociais ampliados, mantendo-se sujeitos às mesmas diretrizes de uso ético da comunidade.</p>
          </section>

          <section>
            <h3>6. Alterações nos Termos e Foro</h3>
            <p>Estes termos podem ser atualizados a qualquer momento para refletir novas funcionalidades ou adequações legais. Eventuais controvérsias serão dirimidas no foro da Comarca de João Pessoa, Estado da Paraíba, com renúncia a qualquer outro.</p>
          </section>
        </div>
        <div class="legal-dialog-footer">
          <button id="termsAgreeBtn" class="primary-button" type="button">Entendi e Aceito os Termos</button>
        </div>
      </dialog>

      <!-- Dialog de Política de Privacidade e LGPD -->
      <dialog id="privacyDialog" class="account-dialog legal-dialog" aria-labelledby="privacyDialogTitle">
        <button id="closePrivacyDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="legal-dialog-head">
          <span class="compliance-badge">LGPD · LEI 13.709/2018 · GOOGLE ADSENSE</span>
          <h2 id="privacyDialogTitle">Política de Privacidade &amp; Proteção de Dados</h2>
          <p class="legal-dialog-meta">Transparência total sobre como tratamos seus dados e utilizamos cookies do Google AdSense.</p>
        </div>
        <div class="legal-dialog-content">
          <section>
            <h3>1. Identificação do Controlador e Encarregado (DPO)</h3>
            <p>A plataforma <strong>Hora da Maré</strong> atua como controladora dos dados pessoais tratados no âmbito de seus serviços. Para dúvidas, solicitações ou exercício de direitos de privacidade, entre em contato diretamente com nosso Encarregado de Proteção de Dados pelo canal: <a href="mailto:privacidade@horadamare.com.br">privacidade@horadamare.com.br</a>.</p>
          </section>

          <section>
            <h3>2. Dados Pessoais Coletados e Finalidades</h3>
            <p>Coletamos apenas as informações estritamente necessárias para o funcionamento do serviço e da comunidade de pescadores:</p>
            <ul>
              <li><strong>Dados de Autenticação:</strong> E-mail, nome público de pescador e credencial criptografada para acesso à conta (via Firebase Auth);</li>
              <li><strong>Dados do Perfil do Pescador:</strong> Localidade preferida (cidade/praia), biografia curta, foto de perfil, redes sociais e telefone/WhatsApp (opcionais, configurados livremente pelo titular);</li>
              <li><strong>Dados de Pescarias e Capturas:</strong> Espécie capturada, quantidade, peso estimado, data, praia/ponto de pesca, relato da pescaria e fotografia do troféu;</li>
              <li><strong>Torneios Privados entre Amigos:</strong> Dados da disputa e fotografias submetidas exclusivamente a um torneio ficam retidos por até <strong>7 dias após o encerramento</strong> do torneio, sendo eliminados automaticamente em seguida (sem afetar seu diário pessoal, perfil ou ranking mensal);</li>
              <li><strong>Dados Técnicos e Preferências Locais:</strong> Endereço IP anonimizado, dados analíticos de desempenho e ponto de pesca selecionado para salvar em seu navegador via <code>localStorage</code>.</li>
            </ul>
          </section>

          <section class="legal-highlight-box">
            <h3>3. Google AdSense, Cookies de Publicidade e Tecnologias de Terceiros</h3>
            <p>Para financiar a infraestrutura gratuita de tábuas de maré, o Maré Certa utiliza o programa de publicidade <strong>Google AdSense</strong>. De acordo com as políticas do Google para editores e a legislação vigente, informamos que:</p>
            <ul>
              <li><strong>Cookies de Terceiros:</strong> O Google, como fornecedor terceirizado, utiliza cookies (incluindo o cookie DART / DoubleClick) para veicular anúncios neste site;</li>
              <li><strong>Anúncios Personalizados:</strong> Com esses cookies, o Google e seus parceiros podem veicular anúncios para você com base nas suas visitas ao Maré Certa e/ou a outros sites na Internet;</li>
              <li><strong>Como Desativar a Publicidade Personalizada:</strong> Você pode desativar anúncios personalizados do Google a qualquer momento acessando a página oficial de <a href="https://adssettings.google.com" target="_blank" rel="noreferrer">Configurações de Anúncios do Google (Google Ads Settings) ↗</a>. Alternativamente, você pode desativar o uso de cookies de fornecedores terceiros acessando o portal de autorregulamentação <a href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer">AboutAds.info ↗</a>.</li>
            </ul>
          </section>

          <section>
            <h3>4. Bases Legais e Direitos do Titular (LGPD)</h3>
            <p>Em conformidade com a Lei Geral de Proteção de Dados (Art. 18 da Lei Federal nº 13.709/2018), todo pescador titular de dados tem o direito de, a qualquer momento:</p>
            <ul>
              <li><strong>Confirmar a existência</strong> de tratamento e acessar os dados associados à sua conta;</li>
              <li><strong>Corrigir</strong> dados incompletos, inexatos ou desatualizados diretamente na aba do seu Perfil;</li>
              <li><strong>Solicitar a eliminação</strong> de suas capturas, fotos ou o cancelamento integral de sua conta (botão de excluir captura no diário ou por e-mail ao DPO);</li>
              <li><strong>Revogar o consentimento</strong> a qualquer momento sobre cookies de publicidade não essenciais.</li>
            </ul>
          </section>

          <section>
            <h3>5. Armazenamento Seguro e Otimização</h3>
            <p>Os dados são transmitidos com criptografia SSL/TLS e processados sob regras estritas de segurança em nuvem. As fotos de troféus enviadas passam por compressão WebP de alta eficiência diretamente no navegador do usuário, reduzindo consumo de dados de internet móvel na praia.</p>
          </section>
        </div>
        <div class="legal-dialog-footer">
          <button id="privacyAgreeBtn" class="primary-button" type="button">Entendi a Política de Privacidade</button>
        </div>
      </dialog>

      <!-- Banner de Consentimento de Cookies da LGPD -->
      <aside id="cookieConsentBanner" class="cookie-consent-banner" aria-label="Aviso de Privacidade e Cookies LGPD" hidden>
        <div class="cookie-banner-content">
          <div class="cookie-banner-text">
            <span class="cookie-banner-icon" aria-hidden="true">🍪</span>
            <p>
              <strong>Privacidade e cookies no Maré Certa:</strong> Utilizamos cookies essenciais e tecnologias do <strong>Google AdSense</strong> para personalizar anúncios de pesca e analisar audiência, de acordo com a <strong>LGPD (Lei 13.709/18)</strong>.
            </p>
          </div>
          <div class="cookie-banner-actions">
            <button type="button" class="cookie-btn-link" data-open-legal="privacy">Privacidade (LGPD)</button>
            <button type="button" class="cookie-btn-link" data-open-legal="terms">Termos de Uso</button>
            <button type="button" id="acceptAllCookiesBtn" class="primary-button cookie-btn-accept">Aceitar e Continuar</button>
          </div>
        </div>
      </aside>

      <!-- Modal de Instalação do Aplicativo (PWA / Adicionar à Tela de Início) -->
      <dialog id="pwaInstallDialog" class="account-dialog pwa-install-dialog" aria-labelledby="pwaInstallDialogTitle">
        <button id="closePwaInstallDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="pwa-dialog-hero">
          <div class="pwa-homescreen-Preview">
            <div class="pwa-app-icon-showcase">
              <img src="./assets/pwa-app-icon.jpg" width="96" height="96" alt="Ícone do Aplicativo Maré Certa na Tela Inicial" />
              <span class="pwa-icon-label">Maré Certa</span>
            </div>
          </div>
          <div class="pwa-dialog-copy">
            <span class="eyebrow">📲 WEB APP OFICIAL · ACESSO RÁPIDO NA PRAIA</span>
            <h2 id="pwaInstallDialogTitle">Salve o Maré Certa na sua Tela Inicial</h2>
            <p>Tenha o aplicativo oficial com o ícone exclusivo na home do seu celular ou computador. Abre em tela cheia, carrega instantaneamente na areia e não consome espaço de armazenamento.</p>
          </div>
        </div>

        <div id="pwaNativePromptBox" class="pwa-native-prompt-box" hidden>
          <button id="pwaTriggerNativeBtn" class="primary-button pwa-native-cta-btn" type="button">
            ⚡ Instalar Aplicativo Agora (1 Toque)
          </button>
          <small>Instalação direta verificada pelo navegador</small>
        </div>

        <div class="pwa-platform-tabs" role="tablist" aria-label="Instruções por sistema">
          <button type="button" class="pwa-plat-tab is-active" data-pwa-tab="android" role="tab" aria-selected="true">🤖 Android (Chrome)</button>
          <button type="button" class="pwa-plat-tab" data-pwa-tab="ios" role="tab" aria-selected="false">🍎 iPhone / iPad (Safari)</button>
          <button type="button" class="pwa-plat-tab" data-pwa-tab="desktop" role="tab" aria-selected="false">💻 Computador</button>
        </div>

        <div id="pwaGuideAndroid" class="pwa-guide-panel" data-pwa-panel="android">
          <ol class="pwa-steps-list">
            <li>
              <span class="pwa-step-num">1</span>
              <div>
                <strong>Toque no menu do navegador (⋮)</strong>
                <p>No canto superior direito do Google Chrome ou Samsung Internet, toque nos três pontinhos.</p>
              </div>
            </li>
            <li>
              <span class="pwa-step-num">2</span>
              <div>
                <strong>Escolha "Instalar aplicativo" ou "Adicionar à tela inicial"</strong>
                <p>O ícone do peixe do <strong>Maré Certa</strong> será exibido na confirmação.</p>
              </div>
            </li>
            <li>
              <span class="pwa-step-num">3</span>
              <div>
                <strong>Confirme em "Instalar"</strong>
                <p>Pronto! O app ficará salvo junto aos seus aplicativos favoritos na tela inicial.</p>
              </div>
            </li>
          </ol>
        </div>

        <div id="pwaGuideIos" class="pwa-guide-panel" data-pwa-panel="ios" hidden>
          <ol class="pwa-steps-list">
            <li>
              <span class="pwa-step-num">1</span>
              <div>
                <strong>Toque no botão Compartilhar <span class="pwa-inline-badge">􀈂 Compartilhar ⬆️</span></strong>
                <p>Na barra inferior do Safari (iPhone) ou superior (iPad), toque no ícone de quadrado com uma seta para cima.</p>
              </div>
            </li>
            <li>
              <span class="pwa-step-num">2</span>
              <div>
                <strong>Role a lista e toque em "Adicionar à Tela de Início" <span class="pwa-inline-badge">＋ Adicionar à Tela de Início</span></strong>
                <p>Você verá o ícone azul do peixe e o nome <strong>Maré Certa</strong>.</p>
              </div>
            </li>
            <li>
              <span class="pwa-step-num">3</span>
              <div>
                <strong>Toque em "Adicionar" no canto superior direito</strong>
                <p>O aplicativo aparecerá imediatamente na home do seu iPhone!</p>
              </div>
            </li>
          </ol>
        </div>

        <div id="pwaGuideDesktop" class="pwa-guide-panel" data-pwa-panel="desktop" hidden>
          <ol class="pwa-steps-list">
            <li>
              <span class="pwa-step-num">1</span>
              <div>
                <strong>Clique no ícone de instalação na barra de endereços 🖥️</strong>
                <p>No Chrome ou Edge, clique no ícone de computador com uma seta (ao lado da estrela de favoritos no topo).</p>
              </div>
            </li>
            <li>
              <span class="pwa-step-num">2</span>
              <div>
                <strong>Confirme em "Instalar" ou use <kbd>Ctrl</kbd> + <kbd>D</kbd> para Favoritar</strong>
                <p>O Maré Certa abrirá em uma janela dedicada e criará um atalho na sua Área de Trabalho ou Barra de Tarefas.</p>
              </div>
            </li>
          </ol>
        </div>

        <div class="pwa-dialog-footer">
          <div class="pwa-benefits-pills">
            <span>✓ Ícone exclusivo na Home</span>
            <span>✓ Tela cheia sem barras</span>
            <span>✓ Rápido na praia</span>
          </div>
          <button id="pwaDialogDoneBtn" class="primary-button" type="button">Entendi, obrigado!</button>
        </div>
      </dialog>

      <!-- Diálogo de Denúncia de Comentário Abusivo ao Admin -->
      <dialog id="reportCommentDialog" class="account-dialog report-dialog" aria-labelledby="reportCommentDialogTitle">
        <button id="closeReportCommentDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="report-dialog-head">
          <span class="compliance-badge">🛡️ MODERAÇÃO E SEGURANÇA DA COMUNIDADE</span>
          <h2 id="reportCommentDialogTitle">Denunciar Comentário ao Administrador</h2>
          <p class="legal-dialog-meta">Relate ofensas, desrespeito, ameaças, spam ou pesca irregular. Sua denúncia será analisada diretamente pelo Administrador no painel de controle.</p>
        </div>
        <div class="report-comment-preview card">
          <small>Comentário a ser denunciado:</small>
          <blockquote id="reportTargetCommentText">""</blockquote>
          <div class="report-target-author">Autor: <strong id="reportTargetAuthorName">Pescador</strong></div>
        </div>
        <form id="reportCommentForm" class="report-comment-form">
          <input type="hidden" name="reportPostId" id="reportPostIdInput" />
          <input type="hidden" name="reportCommentId" id="reportCommentIdInput" />
          <input type="hidden" name="reportOffenderUid" id="reportOffenderUidInput" />
          <input type="hidden" name="reportOffenderName" id="reportOffenderNameInput" />
          <label for="reportReasonInput">Descreva o que ocorreu (motivo da denúncia) *
            <textarea id="reportReasonInput" name="reportReason" rows="3" required placeholder="Escreva detalhadamente o ocorrido para análise do administrador..."></textarea>
          </label>
          <div class="report-dialog-actions">
            <button type="button" id="cancelReportBtn" class="text-button">Cancelar</button>
            <button type="submit" class="primary-button is-danger-btn">🚩 Enviar Denúncia ao Admin</button>
          </div>
        </form>
      </dialog>

      <!-- Diálogo Responsivo: Comentário Bloqueado pela Google Perspective API -->
      <dialog id="perspectiveBlockedDialog" class="account-dialog danger-confirm-modal perspective-blocked-dialog" aria-labelledby="perspectiveBlockedTitle">
        <button id="closePerspectiveBlockedDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="danger-modal-box">
          <div class="danger-modal-header">
            <span class="danger-modal-icon" aria-hidden="true">🛡️</span>
            <div class="danger-modal-title-group">
              <span class="compliance-badge danger-badge">MODERAÇÃO AUTOMÁTICA · GOOGLE PERSPECTIVE API</span>
              <h2 id="perspectiveBlockedTitle">Comentário Bloqueado</h2>
            </div>
          </div>
          <p id="perspectiveBlockedReason" class="danger-warning-text">
            Identificamos linguagem imprópria ou ofensiva no seu comentário. O conteúdo não foi publicado para preservar o respeito na comunidade.
          </p>
          <div class="danger-deletion-summary">
            <div class="danger-summary-item">
              <span class="danger-bullet">🗑️</span>
              <div>
                <strong>Ação da Moderação</strong>
                <p id="perspectiveBlockedTerm">Comentário apagado e não enviado ao feed</p>
              </div>
            </div>
            <div class="danger-summary-item">
              <span class="danger-bullet">📋</span>
              <div>
                <strong>Registro de Auditoria</strong>
                <p>Esta ocorrência foi registrada para análise e ação da administração.</p>
              </div>
            </div>
          </div>
          <div class="danger-modal-actions">
            <button id="perspectiveBlockedDoneBtn" type="button" class="primary-button">Entendi</button>
          </div>
        </div>
      </dialog>

      <!-- Diálogo Responsivo: Suspensão com Bloqueio de Acessos do PRO -->
      <dialog id="proBlockedSuspensionDialog" class="account-dialog danger-confirm-modal" aria-labelledby="proBlockedTitle">
        <button id="closeProBlockedDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="danger-modal-box">
          <div class="danger-modal-header">
            <span class="danger-modal-icon" aria-hidden="true">🚫</span>
            <div class="danger-modal-title-group">
              <span class="compliance-badge danger-badge">ACESSO RESTRITO PELA MODERAÇÃO</span>
              <h2 id="proBlockedTitle">Acesso PRO Bloqueado</h2>
            </div>
          </div>
          <p id="proBlockedMessage" class="danger-warning-text">
            Sua conta está com restrição temporária: <strong>bloqueando os acessos do pro</strong>.
          </p>
          <div class="danger-deletion-summary">
            <div class="danger-summary-item">
              <span class="danger-bullet">⏳</span>
              <div>
                <strong>Tempo restante de suspensão</strong>
                <p id="proBlockedCountdownText">Calculando dias restantes...</p>
              </div>
            </div>
            <div class="danger-summary-item">
              <span class="danger-bullet">🔒</span>
              <div>
                <strong>Motivo registrado</strong>
                <p id="proBlockedReasonText">bloqueando os acessos do pro</p>
              </div>
            </div>
          </div>
          <div class="danger-modal-actions">
            <button id="proBlockedDoneBtn" type="button" class="primary-button">Fechar</button>
          </div>
        </div>
      </dialog>

      <!-- Painel Administrativo: Gestão de Contas PRO / VIP Sem Custo -->
      <dialog id="adminProDialog" class="account-dialog admin-pro-dialog" aria-labelledby="adminProDialogTitle">
        <button id="closeAdminProDialog" class="close-dialog" type="button" aria-label="Fechar">×</button>
        <div class="admin-dialog-head">
          <div class="admin-head-badges">
            <span class="compliance-badge">🛡️ CONTA DE ADMINISTRADOR · GESTÃO DE COMUNIDADE</span>
            <span class="admin-zero-cost-pill">👑 Liberação PRO 100% Gratuita (R$ 0)</span>
          </div>
          <h2 id="adminProDialogTitle">Painel Admin — Selecionar Pessoas Premium Sem Pagar</h2>
          <p class="legal-dialog-meta">Conceda ou revogue o acesso <strong>Clube Pescador PRO (Cortesia / VIP)</strong> para pescadores parceiros, amigos, embaixadores ou membros da comunidade sem necessidade de pagamento no Mercado Pago.</p>
        </div>

        <div class="admin-sync-bar" role="region" aria-label="Sincronização em tempo real">
          <div class="admin-sync-info">
            <span class="admin-sync-dot" aria-hidden="true"></span>
            <span id="adminSyncStatusText">Sincronização em tempo real ativa</span>
            <span id="adminSyncCountdown" class="admin-sync-countdown">· Atualizando em 15s</span>
          </div>
          <div class="admin-sync-actions">
            <button id="adminRefreshNowBtn" class="admin-refresh-btn" type="button" title="Buscar novas contas e capturas no Firebase agora">
              <span class="refresh-icon" aria-hidden="true">🔄</span> <span>Atualizar agora</span>
            </button>
            <label class="admin-auto-refresh-toggle" title="Ativar ou pausar atualização automática a cada 15 segundos">
              <input type="checkbox" id="adminAutoRefreshCheck" checked />
              <span>A cada 15s</span>
            </label>
            <button id="adminPurgeTestUsersBtn" class="admin-refresh-btn" type="button" title="Limpar dados e pescadores de teste do painel e cache" style="border-color:rgba(244,63,94,0.45);color:#fda4af;">
              <span aria-hidden="true">🧹</span> <span>Limpar Dados de Teste</span>
            </button>
          </div>
        </div>

        <div class="admin-kpi-strip">
          <div class="admin-kpi-box">
            <strong id="adminTotalUsersCount">0</strong>
            <span>Pescadores na Lista</span>
          </div>
          <div class="admin-kpi-box is-gold">
            <strong id="adminTotalVipCount">0</strong>
            <span>Com PRO Grátis Ativo</span>
          </div>
          <div class="admin-kpi-box is-danger">
            <strong id="adminTotalBannedCount">0</strong>
            <span>Banidos / Excluídos</span>
          </div>
          <div class="admin-kpi-box is-danger">
            <strong id="adminTotalReportsCount">0</strong>
            <span>Denúncias Pendentes</span>
          </div>
          <div class="admin-kpi-box">
            <strong id="adminMyCurrentStatus">Padrão</strong>
            <span>Sua Conta Atual</span>
          </div>
        </div>

        <div class="admin-self-quick-bar">
          <div>
            <strong>⚡ Atalho para sua própria conta</strong>
            <small>Libere ou teste o status PRO Cortesia imediatamente no seu usuário atual.</small>
          </div>
          <button id="adminGrantCurrentMeBtn" class="primary-button admin-self-btn" type="button">
            👑 Liberar PRO Grátis na Minha Conta Atual
          </button>
        </div>

        <form id="adminGrantByEmailForm" class="admin-grant-form">
          <div class="admin-form-title">➕ Adicionar / Pré-Aprovar Pessoa por Nome ou E-mail</div>
          <div class="admin-form-grid">
            <label>Nome do pescador(a)
              <input name="vipName" maxlength="50" placeholder="Ex.: João Pescador" required />
            </label>
            <label>E-mail da conta (ou identificador)
              <input name="vipEmail" type="text" maxlength="80" placeholder="Ex.: joao@email.com" required />
            </label>
            <label>Categoria da Cortesia
              <select name="vipRole">
                <option value="PRO Cortesia (Liberado pelo Admin)">👑 PRO Cortesia (Sem Custo)</option>
                <option value="Parceiro Oficial · VIP">⚓ Parceiro Oficial · VIP</option>
                <option value="Embaixador Maré Certa">🏆 Embaixador Maré Certa</option>
                <option value="Convidado da Família PRO">🎣 Convidado da Família PRO</option>
              </select>
            </label>
            <label>Duração do Premium
              <select name="vipDuration">
                <option value="3">3 dias (Degustação)</option>
                <option value="30">1 mês (30 dias)</option>
                <option value="365" selected>1 ano (365 dias)</option>
                <option value="3650">Vitalício / Cortesia Indeterminada</option>
              </select>
            </label>
          </div>
          <div class="admin-form-actions">
            <button type="submit" class="primary-button">👑 Conceder Premium Sem Pagar</button>
            <span id="adminGrantFeedback" class="profile-saved-pill" hidden>✓ Acesso PRO Cortesia liberado!</span>
          </div>
        </form>

        <div class="admin-users-section">
          <div class="admin-users-toolbar">
            <input id="adminUserSearchInput" type="search" placeholder="🔍 Buscar pescador por nome, e-mail ou praia…" autocomplete="off" />
            <div class="admin-filter-pills" role="group" aria-label="Filtrar usuários">
              <button type="button" class="admin-filter-btn is-active" data-admin-filter="all" aria-pressed="true">Todos</button>
              <button type="button" class="admin-filter-btn" data-admin-filter="vip" aria-pressed="false">👑 Com PRO Grátis</button>
              <button type="button" class="admin-filter-btn" data-admin-filter="free" aria-pressed="false">🔒 Contas Gratuitas</button>
              <button type="button" class="admin-filter-btn" data-admin-filter="banned" aria-pressed="false">🚫 Banidos / Excluídos</button>
            </div>
          </div>
          <div id="adminUsersList" class="admin-users-list" role="region" aria-live="polite"></div>
        </div>

        <section class="admin-perspective-section" id="adminPerspectiveSection" aria-labelledby="adminPerspectiveTitle">
          <div class="admin-word-filter-head">
            <div>
              <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap;">
                <h3 id="adminPerspectiveTitle" style="margin:0;">🛡️ Google Perspective API · Moderação Inteligente</h3>
                <span id="perspectiveActiveBadge" class="admin-source-tag" style="background:rgba(34,197,94,0.18);border-color:rgba(34,197,94,0.45);color:#86efac;font-weight:700;">🟢 Perspective API Ativa</span>
              </div>
              <p class="legal-dialog-meta">
                Moderação automática de linguagem com a <strong>Google Perspective API (Jigsaw)</strong>. Avalia em tempo real a probabilidade de toxicidade, insultos, palavrões, crimes ambientais na pesca e práticas ilícitas em postagens, relatos e comentários.
              </p>
            </div>
            <span id="perspectiveEngineMode" class="admin-source-tag">Motor Google Perspective (PT-BR)</span>
          </div>

          <form id="adminPerspectiveConfigForm" class="admin-perspective-config-form">
            <div class="admin-perspective-grid">
              <div class="admin-perspective-field">
                <label for="perspectiveApiKeyInput">Chave da Google Perspective API (Opcional):</label>
                <input id="perspectiveApiKeyInput" name="perspectiveApiKey" type="password" placeholder="Ex.: AIzaSy... (em branco opera via motor local calibrado)" autocomplete="off" />
                <small class="admin-field-hint">Caso não insira chave do Google Cloud, a aplicação opera com o modelo calibrado integrado sem custos e com alta disponibilidade.</small>
              </div>
              <div class="admin-perspective-field">
                <label for="perspectiveThresholdInput">Limiar de Bloqueio da Toxicidade (Sensibilidade):</label>
                <div style="display:flex;align-items:center;gap:10px;">
                  <input id="perspectiveThresholdInput" name="perspectiveThreshold" type="range" min="0.40" max="0.95" step="0.05" value="0.70" style="flex:1;" />
                  <span id="perspectiveThresholdValue" style="font-weight:700;min-width:44px;color:#55ecd3;">70%</span>
                </div>
                <small class="admin-field-hint">Comentários e textos com probabilidade tóxica igual ou superior a este limiar são bloqueados imediatamente.</small>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:12px;margin-top:10px;">
              <button type="submit" class="primary-button">💾 Salvar Configurações da API</button>
              <span id="adminPerspectiveFeedback" class="profile-saved-pill" hidden>✓ Configurações da Perspective API salvas!</span>
            </div>
          </form>

          <div class="admin-perspective-tester">
            <h4>🧪 Simulador da Perspective API (Teste de Bloqueio em Tempo Real)</h4>
            <p class="legal-dialog-meta">Simule um usuário digitando comentários para verificar se a API da Google bloqueia palavrões e ofensas ou aprova conteúdos legítimos:</p>
            <div class="admin-perspective-tester-controls">
              <input id="perspectiveTestInput" type="text" placeholder="Digite uma frase ou palavrão de teste (ex.: esse lugar é uma porra de praia, seu idiota)..." />
              <button id="perspectiveTestBtn" type="button" class="primary-button secondary">⚡ Simular Análise da API</button>
            </div>
            <div id="perspectiveTestResult" class="perspective-test-result" hidden></div>
          </div>
        </section>

        <section class="admin-reports-section" id="adminReportsSection" aria-labelledby="adminReportsTitle">
          <div class="admin-reports-head">
            <div>
              <h3 id="adminReportsTitle">🚨 Denúncias de Comentários Recebidas</h3>
              <p class="legal-dialog-meta">Comentários denunciados por donos de postagens e pescadores da comunidade. Veja o autor, o comentário, o relato do ocorrido e aplique a punição cabível.</p>
            </div>
            <span id="adminReportsCountBadge" class="admin-source-tag">0 pendente(s)</span>
          </div>
          <div class="admin-reports-toolbar">
            <div class="admin-filter-pills" role="group" aria-label="Filtrar denúncias">
              <button type="button" class="admin-filter-btn is-active" data-reports-filter="pending" aria-pressed="true">
                🚨 Novas Denúncias (<span id="adminPendingReportsCount">0</span>)
              </button>
              <button type="button" class="admin-filter-btn" data-reports-filter="resolved" aria-pressed="false">
                ✅ Resolvidas / Arquivadas (<span id="adminResolvedReportsCount">0</span>)
              </button>
              <button type="button" class="admin-filter-btn" data-reports-filter="all" aria-pressed="false">
                📋 Todas (<span id="adminAllReportsCount">0</span>)
              </button>
            </div>
          </div>
          <div id="adminReportsList" class="admin-reports-list" role="region" aria-live="polite"></div>
        </section>

        <div class="legal-dialog-footer">
          <button id="adminProDoneBtn" class="primary-button" type="button">Concluir e Fechar Painel</button>
        </div>
      </dialog>`;

html = replace(html, '</dialog>', `</dialog>${shareAndPaywallDialogsHtml}\n${renderCreateTournamentModal()}\n${renderSubmitCatchModal()}\n${renderAuditPhotoLightboxModal()}`);

// Bottom Navigation Bar mobile (estilo app nativo; oculto no desktop via CSS)
const mobileBottomNavHtml = `
    <nav id="mobileBottomNav" class="mobile-bottom-nav" aria-label="Navegação principal mobile">
      <button type="button" class="mobile-bottom-item is-active" data-bottom-tab="forecast" aria-controls="forecastPanel" aria-current="page">
        <svg class="mobile-bottom-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M2 7c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0 2 .9 2 .9" />
          <path d="M2 12.5c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0 2 .9 2 .9" />
          <path d="M2 18c2-1.8 4-1.8 6 0s4 1.8 6 0 4-1.8 6 0 2 .9 2 .9" />
        </svg>
        <span class="mobile-bottom-label">Maré</span>
      </button>
      <button type="button" class="mobile-bottom-item" data-bottom-tab="tips" aria-controls="tipsPanel">
        <svg class="mobile-bottom-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" />
        </svg>
        <span class="mobile-bottom-label">Dicas</span>
      </button>
      <button type="button" class="mobile-bottom-item is-center-action" data-bottom-tab="ranking" aria-controls="rankingPanel" aria-label="Capturas e Ranking" title="Capturas e Ranking">
        <span class="mobile-bottom-center-orb">
          <svg class="mobile-bottom-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          <span id="mobileRankingBadge" class="mobile-bottom-badge" hidden>0</span>
        </span>
      </button>
      <button type="button" class="mobile-bottom-item" data-bottom-tab="species" aria-controls="speciesPanel">
        <svg class="mobile-bottom-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6.5 12c2.5-4 6.5-5.5 11.5-4.5-1 2.2-1 6.8 0 9-5 1-9-.5-11.5-4.5Z" />
          <path d="M6.5 12 2.5 8.5v7L6.5 12Z" />
          <circle cx="14.5" cy="11.2" r="0.8" fill="currentColor" stroke="none" />
        </svg>
        <span class="mobile-bottom-label">Espécies</span>
      </button>
      <button type="button" class="mobile-bottom-item" data-bottom-tab="tournaments" aria-controls="tournamentsPanel">
        <svg class="mobile-bottom-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 4h12v4a6 6 0 0 1-12 0V4Z" />
          <path d="M6 6H3.5a2 2 0 0 0 0 4H6" />
          <path d="M18 6h2.5a2 2 0 0 1 0 4H18" />
          <path d="M12 14v4" />
          <path d="M8 20h8" />
        </svg>
        <span class="mobile-bottom-label">Torneios</span>
      </button>
    </nav>`;

html = replace(html, '</body>', `${mobileBottomNavHtml}\n  </body>`);

html = replace(html, 'src="./app.js"', 'src="./app-b.js"');
html = replace(html, 'src="./ranking.js"', 'src="./ranking-b.js"');
html = replace(html, 'id="marineTitle">Condições médias do dia.', 'id="marineTitle">Condições por janela.');
html = replace(html, '<p id="marineEmpty"', '<div id="marineWindowTabs" class="marine-window-tabs" role="tablist" aria-label="Condições marítimas por janela"></div>\n          <p id="marineEmpty"');
html = replace(html, 'Calculando médias de vento e mar…', 'Calculando as condições de cada janela…');
html = replace(html, '<div id="marineContent" hidden>', '<div id="marineContent" role="tabpanel" hidden>');
html = html.replace(/<details class="marine-score-details">[\s\S]*?<\/details>/, '<details class="marine-score-details"><summary>Como a nota é calculada?</summary><p>A nota de cada janela é a média das notas dos horários previstos dentro daquele intervalo de quatro horas. Cada horário combina ondas (até 50 pontos), vento (até 35) e rajadas (até 15).</p><p>Usamos as amostras horárias dentro do intervalo, incluindo o dia anterior quando necessário. A nota exige todos os horários completos; campos com lacunas ficam indisponíveis. Ondas ≥ 2 m, vento &gt; 28 km/h, rajadas ≥ 40 km/h ou trovoadas em qualquer horário da janela destacam atenção.</p><p>Período, direção, pressão e temperatura dão contexto e não somam pontos. O índice é experimental; não mede chance de captura nem segurança.</p><p id="marineScoreBreakdown"></p></details>');

// Painel Admin: removido da página pública e movido para dist/admin.html (página isolada com login)
const adminBlockMatch = html.match(/\s*<!-- Painel Administrativo[\s\S]*?<\/dialog>/);
if (!adminBlockMatch) throw new Error('Bloco do Painel Admin não encontrado.');
html = html.replace(adminBlockMatch[0], '');
html = replace(html, '\n            <button id="openAdminProBtn" class="admin-panel-trigger-btn" type="button">🛡️ Painel Admin: Liberar PRO Grátis</button>', '');
html = replace(html, '\n            <button id="proSandboxToggleBtn" class="pro-sandbox-btn" type="button">🧪 Sandbox Local: Simular Assinante PRO Ativo</button>', '');
html = replace(html, '\n            <button id="openAdminFromAccountBtn" class="admin-panel-trigger-btn" type="button">🛡️ Painel Admin: Selecionar Pessoas PRO Sem Pagar</button>', '');

const adminPanelSection = adminBlockMatch[0]
  .replace(/<!-- Painel Administrativo[^>]*-->/, '')
  .replace('<dialog id="adminProDialog" class="account-dialog admin-pro-dialog"', '<section id="adminProDialog" class="card admin-pro-page-panel"')
  .replace(/<button id="closeAdminProDialog"[^>]*>×<\/button>/, '')
  .replace('<button id="adminProDoneBtn" class="primary-button" type="button">Concluir e Fechar Painel</button>', '<button id="adminLogoutBtn" class="text-button logout-outline-btn" type="button">Sair do painel admin</button>')
  .replace(/<\/dialog>\s*$/, '</section>');

const adminHtml = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <meta name="robots" content="noindex, nofollow" />
    <meta name="theme-color" content="#061b2a" />
    <title>Admin · Hora da Maré</title>
    <link rel="icon" href="/assets/pwa-app-icon.jpg" />
    <link rel="stylesheet" href="/styles.css" />
    <link rel="stylesheet" href="/versao-b.css" />
  </head>
  <body class="preview-b admin-page">
    <div class="shell admin-shell">
      <header class="topbar">
        <span class="brand"><span class="brand-mark" aria-hidden="true" style="width:34px;height:34px;border-radius:10px;">${brandLogoSvgHtml}</span><span>HORA DA <b>MARÉ</b></span></span>
        <span class="live-pill"><span></span> Área restrita · Administração</span>
      </header>

      <section id="adminLoginCard" class="card admin-login-card" aria-labelledby="adminLoginTitle">
        <span class="eyebrow">🛡️ ACESSO RESTRITO</span>
        <h1 id="adminLoginTitle">Login do Administrador</h1>
        <form id="adminLoginForm" class="admin-login-form">
          <label>Usuário<input name="adminUser" autocomplete="username" required /></label>
          <label>Senha<input name="adminPass" type="password" autocomplete="current-password" required /></label>
          <button class="primary-button" type="submit">Entrar no painel</button>
          <p id="adminLoginError" class="form-message is-error" role="alert" hidden>Usuário ou senha inválidos.</p>
        </form>
      </section>

      <main id="adminPanelArea" hidden>
        ${adminPanelSection}
      </main>
    </div>
    <script type="module" src="/admin.js"></script>
  </body>
</html>
`;
writeFileSync('dist/admin.html', adminHtml);
mkdirSync('dist/admin', { recursive: true });
writeFileSync('dist/admin/index.html', adminHtml);

writeFileSync('dist/versao-b.html', html);
writeFileSync('dist/versao-a.html', baseAHtml);
writeFileSync('dist/versao-b.css', read('src/preview-b/styles.css'));
let appBCode = read('src/preview-b/app.js');
appBCode = replace(
  appBCode,
  `if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}`,
  `if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  const isLocal = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isLocal) {
    navigator.serviceWorker.getRegistrations().then(regs => {
      let hadSw = false;
      Promise.all(regs.map(r => { hadSw = true; return r.unregister(); })).then(() => {
        if ('caches' in window) caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))));
        if (hadSw && !sessionStorage.getItem('sw-purged-v4')) {
          sessionStorage.setItem('sw-purged-v4', '1');
          location.reload();
        }
      });
    }).catch(() => {});
  } else {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}`
);
writeFileSync('dist/app-b.js', appBCode);

// Write PWA Manifest and Service Worker to dist/
const manifestJson = JSON.stringify({
  name: 'Hora da Maré — Tábua da Maré e Pesca',
  short_name: 'Hora da Maré',
  description: 'Tábua de maré oficial, janelas de pesca, tabela solunar, recomendação de equipamento e ranking de pescadores.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait-primary',
  background_color: '#0047ab',
  theme_color: '#061b2a',
  lang: 'pt-BR',
  categories: ['weather', 'sports', 'lifestyle'],
  icons: [
    {
      src: './assets/pwa-icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any'
    },
    {
      src: './assets/pwa-icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any'
    },
    {
      src: './assets/pwa-icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable'
    }
  ]
}, null, 2);
writeFileSync('dist/manifest.webmanifest', manifestJson);

// Write ads.txt for Google AdSense compliance in dist/ and root
const adsTxtContent = `# ads.txt - Maré Certa (Oficial)
# Configuração IAB Tech Lab para Google AdSense
# Substitua pub-0000000000000000 pelo seu ID de editor após a aprovação da conta AdSense.
google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0
`;
writeFileSync('dist/ads.txt', adsTxtContent);
writeFileSync('ads.txt', adsTxtContent);

// Write sitemap.xml & robots.txt for Google Indexing of all 82+ high-volume coastal locations
const seoSlugsForSitemap = SEO_COASTAL_LOCATIONS.map(loc => loc.slug);
const todayIso = new Date().toISOString().slice(0, 10);
const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://horadamare.com.br/</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
${seoSlugsForSitemap
  .map(
    slug => `  <url>
    <loc>https://horadamare.com.br/tabua-da-mare/${slug}/</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.95</priority>
  </url>
  <url>
    <loc>https://horadamare.com.br/?local=${slug}</loc>
    <lastmod>${todayIso}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;
writeFileSync('dist/sitemap.xml', sitemapXml);
writeFileSync('sitemap.xml', sitemapXml);

const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin.html

Sitemap: https://horadamare.com.br/sitemap.xml
`;
writeFileSync('dist/robots.txt', robotsTxt);
writeFileSync('robots.txt', robotsTxt);

const htaccessContent = `# .htaccess — Hora da Maré (horadamare.com.br) · SEO & Core Web Vitals
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /

  # Rotas da API Backend (PHP)
  RewriteRule ^api/mp/create_preference/?$ api/create_preference.php [L,QSA]
  RewriteRule ^api/mp/webhook/?$ api/webhook.php [L,QSA]
  RewriteRule ^api/mp/check_subscription/?$ api/check_subscription.php [L,QSA]
  RewriteRule ^api/mp/revoke_subscription/?$ api/revoke_subscription.php [L,QSA]
  RewriteRule ^api/mp/vip_grants/?$ api/vip_grants.php [L,QSA]
  RewriteRule ^api/mp/simulate_approval/?$ api/simulate_approval.php [L,QSA]
  RewriteRule ^api/s3/upload/?$ api/upload_s3.php [L,QSA]
  RewriteRule ^api/s3/delete/?$ api/delete_s3.php [L,QSA]
  RewriteRule ^api/s3/image/?$ api/upload_s3.php [L,QSA]

  # Rota do Painel Admin (/admin ou /admin/)
  RewriteRule ^admin/?$ admin/index.html [L]

  # Servir páginas pré-renderizadas por cidade (/tabua-da-mare/[slug]/)
  RewriteCond %{REQUEST_FILENAME} -f [OR]
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteRule ^ - [L]

  RewriteRule ^tabua-da-mare/([a-z0-9-]+)/?$ tabua-da-mare/$1/index.html [L]
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css application/javascript application/json image/svg+xml
</IfModule>

<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType text/css "access plus 1 year"
  ExpiresByType application/javascript "access plus 1 year"
  ExpiresByType image/webp "access plus 1 year"
  ExpiresByType image/png "access plus 1 year"
  ExpiresByType image/jpeg "access plus 1 year"
  ExpiresByType image/svg+xml "access plus 1 year"
  ExpiresByType text/html "access plus 15 minutes"
</IfModule>
`;
writeFileSync('dist/.htaccess', htaccessContent);

const swCode = `const CACHE_NAME = 'mare-certa-pwa-v5';
const IS_LOCAL = self.location.hostname === 'localhost' || self.location.hostname === '127.0.0.1';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './versao-b.css',
  './app-b.js',
  './preview-b.js',
  './marine-b.js',
  './tides.js',
  './conditions.js',
  './tabs.js',
  './assets/pwa-app-icon.jpg',
  './assets/chumbadas/chumbada-gota.jpg',
  './assets/chumbadas/chumbada-piramide.jpg',
  './assets/chumbadas/chumbada-garra.png',
  './assets/chumbadas/chumbada-oliva.jpg',
  './assets/chumbadas/chumbada-lapis.png',
  './assets/chumbadas/chumbada-bola.jpg',
  './assets/chumbadas/chumbada-pera.jpg',
  './assets/chumbadas/chumbada-cone.jpg',
  './assets/chumbadas/chumbada-ovo.jpg'
];
self.addEventListener('install', event => {
  if (!IS_LOCAL) {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_ASSETS)).catch(() => {}));
  }
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => IS_LOCAL || k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => {
        if (IS_LOCAL) {
          return self.clients.matchAll({ type: 'window' }).then(clients => {
            clients.forEach(client => client.navigate(client.url));
          });
        }
      })
  );
});
self.addEventListener('fetch', event => {
  if (IS_LOCAL || event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (response && response.status === 200 && event.request.url.startsWith(self.location.origin)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
`;
writeFileSync('dist/sw.js', swCode);

let ranking = read('src/ranking.js');
ranking = replace(
  ranking,
  "import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, updateProfile, signOut, sendPasswordResetEmail } from 'firebase/auth';",
  "import { createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, updateProfile, signOut, sendPasswordResetEmail, sendEmailVerification, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';"
);
ranking = replace(
  ranking,
  "import { ref, runTransaction, onValue, push, remove, serverTimestamp } from 'firebase/database';",
  "import { ref, runTransaction, onValue, push, remove, serverTimestamp, update, set, get } from 'firebase/database';"
);
ranking = replace(
  ranking,
  "import { auth, database } from './firebase.js';",
  `import { auth, database } from './firebase.js';
import { filterCaptures } from './preview-b/model.js';
import {
  renderAchievementsAndStats,
  openShareCardModal,
  enhanceSocialCaptureCard,
  getPendingTrophyPhoto,
  clearPendingTrophyPhoto,
  saveLocalS3Photo,
  isUserPro,
  setProSubscription,
  openProPaywallModal,
  getCaptureCaption,
  saveCaptureCaption,
  getFisherExtendedProfile,
  saveFisherExtendedProfile,
  compressTrophyPhoto,
  renderMyAccountProfile,
  openFisherProfileModal,
  setAdminCommunityContext,
  renderAdminProPanel,
  validateTextAgainstModeration,
  getUserModerationStatus,
  uploadImageToS3,
  uploadCommunityImage,
  deleteObjectsFromS3,
  extractS3KeyFromUrl,
  resolveS3DisplayUrl,
  getLocalS3Photo,
  loadLocalS3Photos,
  applyLocationToMainPage,
  resolveLocationByQuery,
  openImageCropper,
  renderRankingPodium,
  handleSharedCaptureNavigation,
  setupCaptureEditPhoto,
  isPendingTrophyPhotoRemoved,
  setPendingTrophyPhotoRemoved,
  removeLocalS3Photo,
  getSelectedRankingPeriod,
  initRankingPeriodSelector,
  updateRankingSeasonHeader
} from './preview-b/community-enhancements.js';
import {
  renderTournamentCard,
  renderTournamentPodium,
  renderTournamentLeaderboard,
  renderTournamentDetailsHeader,
  renderTournamentsMainView,
  renderUserTournamentSubmissions,
  resolveTournamentPhoto
} from './preview-b/tournaments-view.js';
import {
  stampCatchTelemetry,
  DiaryStorage,
  analyzePersonalPatterns
} from './secret-diary-model.js';
import {
  filterVisibleTournaments,
  extractTournamentMediaUrls,
  getTournamentEndTimestamp
} from './tournaments-model.js';`
);
ranking = replace(
  ranking,
  `async function ensureProfile(user, requestedName) {
  const path = ref(database, \`mareCerta/profiles/\${user.uid}\`);
  // Login and the auth observer can run together. Preserve createdAt atomically.
  await runTransaction(path, existing => profileRecord(existing, requestedName, user.displayName, serverTimestamp()), { applyLocally: false });
  profileReady = true;
  renderAccount(user);
  message('profileStatus', 'Perfil salvo no ranking.');
}`,
  `async function ensureProfile(user, requestedName) {
  const path = ref(database, \`mareCerta/profiles/\${user.uid}\`);
  const finalName = requestedName || user.displayName || 'Pescador';
  const finalEmail = user.email || '';
  await runTransaction(path, existing => ({
    displayName: finalName,
    createdAt: existing?.createdAt ?? serverTimestamp()
  }), { applyLocally: false });
  try {
    saveFisherExtendedProfile(user.uid, {
      displayName: finalName,
      email: finalEmail
    });
  } catch {}
  profileReady = true;
  renderAccount(user);
  message('profileStatus', 'Perfil salvo no ranking.');
}`
);
ranking = replace(
  ranking,
  `function setMode(next) {
  mode = next;
  $('nameField').hidden = next !== 'signup';
  $('authForm').elements.displayName.required = next === 'signup';
  $('authForm').elements.password.autocomplete = next === 'signup' ? 'new-password' : 'current-password';
  $('loginMode').setAttribute('aria-pressed', String(next === 'login'));
  $('signupMode').setAttribute('aria-pressed', String(next === 'signup'));
  $('authSubmit').textContent = next === 'signup' ? 'Criar conta' : 'Entrar';
  $('resetPassword').hidden = next !== 'login'; message('authMessage', '');
}`,
  `function setMode(next) {
  mode = next;
  $('nameField').hidden = next !== 'signup';
  $('authForm').elements.displayName.required = next === 'signup';
  if ($('confirmPasswordField')) {
    $('confirmPasswordField').hidden = next !== 'signup';
    if ($('authForm').elements.confirmPassword) {
      $('authForm').elements.confirmPassword.required = next === 'signup';
    }
  }
  $('authForm').elements.password.autocomplete = next === 'signup' ? 'new-password' : 'current-password';
  $('loginMode').setAttribute('aria-pressed', String(next === 'login'));
  $('signupMode').setAttribute('aria-pressed', String(next === 'signup'));
  $('authSubmit').textContent = next === 'signup' ? 'Criar conta' : 'Entrar';
  if ($('googleAuthBtnText')) {
    $('googleAuthBtnText').textContent = next === 'signup' ? 'Criar conta com Google' : 'Entrar com Google';
  }
  if ($('authPasswordResetView')) $('authPasswordResetView').hidden = true;
  if ($('authFormsMain')) $('authFormsMain').hidden = false;
  $('resetPassword').hidden = next !== 'login'; message('authMessage', '');
}`
);
ranking = replace(
  ranking,
  "if (signup && (name.length < 2 || name.length > 40)) return message('authMessage', 'Informe um nome entre 2 e 40 caracteres.', true);",
  `if (signup && (name.length < 2 || name.length > 40)) return message('authMessage', 'Informe um nome entre 2 e 40 caracteres.', true);
  if (signup) {
    const pwd = form.elements.password.value;
    const confirmPwd = form.elements.confirmPassword ? form.elements.confirmPassword.value : '';
    if (pwd !== confirmPwd) {
      return message('authMessage', 'As senhas informadas não coincidem. Digite a mesma senha nos dois campos para confirmar.', true);
    }
    const nameMod = validateTextAgainstModeration(name, 'nome');
    if (!nameMod.valid) return message('authMessage', nameMod.message, true);
  }
  const emailModStatus = getUserModerationStatus(null, form.elements.email.value.trim());
  if (emailModStatus.isRestricted) return message('authMessage', emailModStatus.message, true);`
);
ranking = replace(
  ranking,
  `    if (signup) {
      signupInProgress = true;
      const { user } = await createUserWithEmailAndPassword(auth, form.elements.email.value.trim(), form.elements.password.value);
      await updateProfile(user, { displayName: name });
      // Auth may notify before updateProfile: use the chosen name for the public record.
      await ensureProfile(user, name);
    } else {
      const { user } = await signInWithEmailAndPassword(auth, form.elements.email.value.trim(), form.elements.password.value);
      await ensureProfile(user);
    }
    form.reset(); renderAccount(auth.currentUser); $('accountDialog').close();
    message('captureMessage', 'Conta conectada. Você já pode registrar suas capturas.');`,
  `    if (signup) {
      signupInProgress = true;
      const { user } = await createUserWithEmailAndPassword(auth, form.elements.email.value.trim(), form.elements.password.value);
      await updateProfile(user, { displayName: name });
      try {
        await sendEmailVerification(user);
      } catch (err) {
        console.warn('Aviso: Verificação de e-mail:', err);
      }
      // Auth may notify before updateProfile: use the chosen name for the public record.
      await ensureProfile(user, name);
    } else {
      const { user } = await signInWithEmailAndPassword(auth, form.elements.email.value.trim(), form.elements.password.value);
      await ensureProfile(user);
    }
    form.reset(); renderAccount(auth.currentUser); $('accountDialog').close();
    message('captureMessage', signup ? \`Bem-vindo(a), \${name}! Enviamos um link de confirmação para \${auth.currentUser?.email || 'seu e-mail'}.\` : 'Conta conectada. Você já pode registrar suas capturas.');`
);
ranking = replace(
  ranking,
  `  if (user) {
    $('profileName').textContent = user.displayName || 'Minha conta'; $('profileEmail').textContent = user.email;
    if (document.activeElement !== $('profileForm').elements.displayName) $('profileForm').elements.displayName.value = user.displayName || '';
    if (!profileReady) message('profileStatus', 'Seu cadastro está conectado; falta salvar o perfil no ranking.');
  }`,
  `  function updateEmailVerificationUI(u) {
    const vBadge = $('profileEmailVerifiedBadge');
    const uBadge = $('profileEmailUnverifiedBadge');
    const rBtn = $('resendEmailVerificationBtn');
    const rMsg = $('resendVerificationMsg');
    if (rMsg) rMsg.hidden = true;
    if (!u || !u.email) {
      if (vBadge) vBadge.hidden = true;
      if (uBadge) uBadge.hidden = true;
      if (rBtn) rBtn.hidden = true;
      return;
    }
    const isV = Boolean(u.emailVerified || u.providerData?.some(p => p.providerId === 'google.com'));
    if (vBadge) vBadge.hidden = !isV;
    if (uBadge) uBadge.hidden = isV;
    if (rBtn) rBtn.hidden = isV;
  }

  if (user) {
    try { localStorage.setItem('mare-certa-last-active-uid', user.uid); } catch {}
    $('profileName').textContent = user.displayName || 'Minha conta';
    $('profileEmail').textContent = user.email;
    updateEmailVerificationUI(user);
    if (document.activeElement !== $('profileForm').elements.displayName) $('profileForm').elements.displayName.value = user.displayName || '';
    if (!profileReady) message('profileStatus', 'Seu cadastro está conectado; falta salvar o perfil no ranking.');
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mare-certa:auth-changed', {
          detail: { user: { uid: user.uid, displayName: user.displayName, email: user.email } }
        }));
      }
    } catch {}
  } else {
    try {
      localStorage.removeItem('mare-certa-last-active-uid');
      localStorage.removeItem('mare-certa-favorites');
    } catch {}
    updateEmailVerificationUI(null);
    if ($('authPasswordResetView')) $('authPasswordResetView').hidden = true;
    if ($('authFormsMain')) $('authFormsMain').hidden = false;
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('mare-certa:auth-changed', { detail: { user: null } }));
        window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', { detail: { uid: null, favorites: [] } }));
      }
    } catch {}
  }`
);
ranking = replace(
  ranking,
  `$('logoutButton').addEventListener('click', async () => {
  try { await signOut(auth); $('accountDialog').close(); }
  catch (error) { message('authMessage', explain(error), true); }
});`,
  `$('logoutButton').addEventListener('click', async () => {
  try {
    await signOut(auth);
    $('accountDialog').close();
    try {
      localStorage.removeItem('mare-certa-last-active-uid');
      localStorage.removeItem('mare-certa-favorites');
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mare-certa:auth-changed', { detail: { user: null } }));
      window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', { detail: { uid: null, favorites: [] } }));
    }
  } catch (error) {
    message('authMessage', explain(error), true);
  }
});`
);
ranking = replace(
  ranking,
  `onAuthStateChanged(auth, async user => {
  profileReady = false; renderAccount(user);
  if (!user || signupInProgress) return;
  try { await ensureProfile(user); }
  catch (error) { message('captureMessage', explain(error), true); message('profileStatus', explain(error), true); }
});`,
  `onAuthStateChanged(auth, async user => {
  profileReady = false; renderAccount(user);
  if (user) {
    try {
      const snap = await get(ref(database, \`mareCerta/extendedProfiles/\${user.uid}/favoriteSpots\`));
      const dbFavs = snap.val();
      if (Array.isArray(dbFavs)) {
        window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', {
          detail: { uid: user.uid, favorites: dbFavs }
        }));
      } else {
        const cached = JSON.parse(localStorage.getItem(\`mare-certa-favorites-\${user.uid}\`) || 'null');
        if (Array.isArray(cached) && cached.length > 0) {
          await update(ref(database, \`mareCerta/extendedProfiles/\${user.uid}\`), {
            favoriteSpots: cached,
            updatedAt: Date.now()
          });
        }
      }
    } catch {}
  } else {
    try {
      localStorage.removeItem('mare-certa-last-active-uid');
      localStorage.removeItem('mare-certa-favorites');
    } catch {}
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mare-certa:auth-changed', { detail: { user: null } }));
      window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', { detail: { uid: null, favorites: [] } }));
    }
  }
  if (!user || signupInProgress) return;
  try { await ensureProfile(user); }
  catch (error) { message('captureMessage', explain(error), true); message('profileStatus', explain(error), true); }
});

if (typeof window !== 'undefined') {
  window.addEventListener('mare-certa:save-favorites', async event => {
    const u = auth.currentUser;
    const { uid, favorites } = event.detail || {};
    if (u && u.uid === uid && Array.isArray(favorites)) {
      try {
        await update(ref(database, \`mareCerta/extendedProfiles/\${uid}\`), {
          favoriteSpots: favorites,
          updatedAt: Date.now()
        });
        if (typeof saveFisherExtendedProfile === 'function') {
          saveFisherExtendedProfile(uid, { favoriteSpots: favorites });
        }
      } catch (err) {
        console.warn('[Favoritos] Falha ao sincronizar com Firebase:', err);
      }
    }
  });
}`
);
ranking = replace(
  ranking,
  `$('resetPassword').addEventListener('click', async () => {
  const email = $('authForm').elements.email.value.trim();
  if (!email) return message('authMessage', 'Informe seu e-mail acima para recuperar a senha.', true);
  try { await sendPasswordResetEmail(auth, email); message('authMessage', 'Se este e-mail tiver uma conta, você receberá instruções para redefinir a senha.'); }
  catch (error) { message('authMessage', explain(error), true); }
});`,
  `const resetTriggerBtn = $('resetPassword');
const authFormsMain = $('authFormsMain');
const authPasswordResetView = $('authPasswordResetView');
const backToLoginBtn = $('backToLoginBtn');
const customResetForm = $('customPasswordResetForm');
const customResetEmail = $('customResetEmail');
const resetSuccessCallout = $('resetSuccessCallout');
const resetErrorMessage = $('resetErrorMessage');
const resetSubmitBtn = $('customResetSubmitBtn');

if (resetTriggerBtn && authFormsMain && authPasswordResetView) {
  resetTriggerBtn.addEventListener('click', () => {
    const curEmail = $('authForm')?.elements?.email?.value?.trim() || '';
    if (customResetEmail) customResetEmail.value = curEmail;
    if (resetSuccessCallout) resetSuccessCallout.hidden = true;
    if (resetErrorMessage) resetErrorMessage.textContent = '';
    authFormsMain.hidden = true;
    authPasswordResetView.hidden = false;
    customResetEmail?.focus();
  });
}

if (backToLoginBtn && authFormsMain && authPasswordResetView) {
  backToLoginBtn.addEventListener('click', () => {
    authPasswordResetView.hidden = true;
    authFormsMain.hidden = false;
    if (resetErrorMessage) resetErrorMessage.textContent = '';
  });
}

if (customResetForm) {
  customResetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = customResetEmail?.value?.trim();
    if (!email) return;

    if (resetSubmitBtn) {
      resetSubmitBtn.disabled = true;
      resetSubmitBtn.textContent = 'Enviando link...';
    }
    if (resetErrorMessage) resetErrorMessage.textContent = '';
    if (resetSuccessCallout) resetSuccessCallout.hidden = true;

    try {
      await sendPasswordResetEmail(auth, email);
      if (resetSuccessCallout) {
        resetSuccessCallout.hidden = false;
        const textEl = $('resetSuccessText');
        if (textEl) {
          textEl.textContent = \`Enviamos as instruções para \${email}. Verifique sua caixa de entrada e a pasta de spam para cadastrar sua nova senha.\`;
        }
      }
      customResetForm.reset();
    } catch (err) {
      if (resetErrorMessage) {
        resetErrorMessage.textContent = explain(err);
      }
    } finally {
      if (resetSubmitBtn) {
        resetSubmitBtn.disabled = false;
        resetSubmitBtn.textContent = 'Enviar link de redefinição ✉️';
      }
    }
  });
}

const resendVerifBtn = $('resendEmailVerificationBtn');
if (resendVerifBtn) {
  resendVerifBtn.addEventListener('click', async () => {
    const u = auth.currentUser;
    if (!u) return;
    resendVerifBtn.disabled = true;
    resendVerifBtn.textContent = 'Enviando...';
    const msgEl = $('resendVerificationMsg');
    try {
      await sendEmailVerification(u);
      if (msgEl) {
        msgEl.hidden = false;
        msgEl.textContent = '✓ Link de confirmação reenviado para ' + u.email + '!';
      }
      let countdown = 60;
      const timer = setInterval(() => {
        countdown--;
        if (countdown > 0) {
          resendVerifBtn.textContent = \`Aguarde (\${countdown}s)\`;
        } else {
          clearInterval(timer);
          resendVerifBtn.disabled = false;
          resendVerifBtn.textContent = 'Reenviar link';
        }
      }, 1000);
    } catch (err) {
      if (msgEl) {
        msgEl.hidden = false;
        msgEl.textContent = 'Aviso: ' + explain(err);
      }
      resendVerifBtn.disabled = false;
      resendVerifBtn.textContent = 'Reenviar link';
    }
  });
}`
);
ranking = replace(
  ranking,
  "if (name.length < 2 || name.length > 40) return message('profileStatus', 'Informe um nome entre 2 e 40 caracteres.', true);",
  "if (name.length < 2 || name.length > 40) return message('profileStatus', 'Informe um nome entre 2 e 40 caracteres.', true);\n  const profMod = validateTextAgainstModeration(name, 'nome do perfil');\n  if (!profMod.valid) return message('profileStatus', profMod.message, true);"
);
ranking = replace(
  ranking,
  "const fields = Object.fromEntries(captureFields.map(name => [name, form.elements.namedItem(name).value]));",
  `const userModStatus = getUserModerationStatus(user.uid, user.email);
    if (userModStatus.isRestricted) throw new CaptureValidationError(userModStatus.message);
    const fields = Object.fromEntries(captureFields.map(name => [name, form.elements.namedItem(name).value]));
    const speciesMod = validateTextAgainstModeration(fields.species, 'espécie');
    if (!speciesMod.valid) throw new CaptureValidationError(speciesMod.message);
    const locationMod = validateTextAgainstModeration(fields.location, 'local / praia');
    if (!locationMod.valid) throw new CaptureValidationError(locationMod.message);
    const captionVal = $('captureCommentInput') ? $('captureCommentInput').value : '';
    const captionMod = validateTextAgainstModeration(captionVal, 'relato da captura');
    if (!captionMod.valid) throw new CaptureValidationError(captionMod.message);`
);
ranking = replace(
  ranking,
  `  const ranking = makeRanking(profiles, captures);
  $('rankingCount').textContent = \`\${ranking.length} participante\${ranking.length === 1 ? '' : 's'}\`;
  $('rankingEmpty').hidden = !!ranking.length || !(readyProfiles && readyCaptures);
  $('rankingRows').replaceChildren();
  for (const person of ranking) {
    const row = document.createElement('tr');
    if (person.uid === auth.currentUser?.uid) row.className = 'my-ranking';
    addCell(row, String(person.rank).padStart(2, '0'), 'rank-position');
    addCell(row, \`\${person.name}\${person.uid === auth.currentUser?.uid ? ' (você)' : ''}\`);
    addCell(row, person.quantity, 'rank-total'); addCell(row, person.species);
    $('rankingRows').append(row);
  }`,
  `  const activeCapturesForRanking = Object.fromEntries(Object.entries(captures).filter(([, cap]) => !getUserModerationStatus(cap?.uid).isRestricted));
  const period = typeof getSelectedRankingPeriod === 'function' ? getSelectedRankingPeriod() : 'current_month';
  const ranking = makeRanking(profiles, activeCapturesForRanking, period);
  renderRankingPodium(ranking, profiles, captures, auth.currentUser?.uid || null);
  if (typeof updateRankingSeasonHeader === 'function') updateRankingSeasonHeader();

  $('rankingCount').textContent = ranking.length ? \`\${ranking.length} participante\${ranking.length === 1 ? '' : 's'}\` : '5 Vagas no Top 5';
  if ($('rankingEmpty')) $('rankingEmpty').hidden = true;
  $('rankingRows').replaceChildren();

  const displayRanking = [...ranking];
  const mockNames = [
    'Pescador 1º lugar',
    'Pescador 2º lugar',
    'Pescador 3º lugar',
    'Pescador 4º lugar',
    'Pescador 5º lugar'
  ];
  for (let pos = displayRanking.length + 1; pos <= 5; pos++) {
    displayRanking.push({
      isPlaceholder: true,
      rank: pos,
      name: mockNames[pos - 1] || \`Pescador \${pos}º lugar\`,
      uid: \`placeholder-slot-\${pos}\`,
      quantity: '—',
      species: '—'
    });
  }

  const tableEntries = displayRanking.slice(3);

  for (const person of tableEntries) {
    const row = document.createElement('tr');
    if (person.isPlaceholder) {
      row.className = 'ranking-slot-row is-placeholder';
      addCell(row, String(person.rank).padStart(2, '0'), 'rank-position is-placeholder');
      const tdFisher = document.createElement('td');
      tdFisher.className = 'ranking-fisher-td is-placeholder';
      tdFisher.innerHTML = '<div class="ranking-fisher-cell"><div class="ranking-avatar-wrap is-default">' +
        '<span class="ranking-avatar-fallback is-default">' + person.rank + 'º</span>' +
        '</div><div class="ranking-fisher-info"><strong class="ranking-name-label is-placeholder">' + person.name + '</strong>' +
        '<span class="ranking-slot-pill">Em disputa</span></div></div>';
      row.append(tdFisher);
      addCell(row, '—', 'rank-total is-empty');
      addCell(row, '—', 'is-empty');
    } else {
      if (person.uid === auth.currentUser?.uid) row.className = 'my-ranking';
      addCell(row, String(person.rank).padStart(2, '0'), 'rank-position');
      const extP = getFisherExtendedProfile(person.uid, profiles?.[person.uid]);
      const av = extP?.avatarUrl || profiles?.[person.uid]?.avatarUrl || '';
      const inits = (person.name || 'Pescador').trim().split(/\\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || 'P').join('');
      const isProM = isUserPro(person.uid, profiles?.[person.uid]?.email);
      const isU = person.uid === auth.currentUser?.uid;
      const tdFisher = document.createElement('td');
      tdFisher.className = 'ranking-fisher-td';
      tdFisher.innerHTML = '<div class="ranking-fisher-cell"><div class="ranking-avatar-wrap is-default">' +
        (av ? '<img src="' + av + '" class="ranking-avatar-img" alt="' + person.name + '" />' : '<span class="ranking-avatar-fallback is-default">' + inits + '</span>') +
        '</div><div class="ranking-fisher-info"><strong class="ranking-name-label">' + person.name + '</strong>' + (isU ? ' <small class="ranking-you-tag">(você)</small>' : '') +
        (isProM ? '<span class="pro-member-badge mini">👑 PRO</span>' : '') + '</div></div>';
      row.append(tdFisher);
      addCell(row, person.quantity, 'rank-total');
      addCell(row, person.species);
    }
    $('rankingRows').append(row);
  }`
);
ranking = replace(
  ranking,
  "try { const local = JSON.parse(localStorage.getItem('mare-certa-location')); if (local?.name) form.elements.location.value = local.name; } catch {}",
  "try { const ext = auth.currentUser ? getFisherExtendedProfile(auth.currentUser.uid) : null; const local = JSON.parse(localStorage.getItem('mare-certa-location') || 'null'); form.elements.location.value = ext?.location || local?.name || ''; } catch {}"
);
ranking = replace(
  ranking,
  "$('cancelCaptureEdit').hidden = true;",
  `$('cancelCaptureEdit').hidden = true;
  if ($('deleteCaptureInEditBtn')) $('deleteCaptureInEditBtn').hidden = true;
  if ($('captureCommentInput')) $('captureCommentInput').value = '';
  setPendingTrophyPhotoRemoved(false);
  clearPendingTrophyPhoto();`
);
ranking = replace(
  ranking,
  "for (const name of captureFields) form.elements.namedItem(name).value = capture[name] ?? '';",
  `for (const name of captureFields) form.elements.namedItem(name).value = capture[name] ?? '';
  if ($('captureCommentInput')) $('captureCommentInput').value = getCaptureCaption(id, capture);
  if ($('deleteCaptureInEditBtn')) $('deleteCaptureInEditBtn').hidden = false;
  setupCaptureEditPhoto(id, capture);`
);
ranking = replace(
  ranking,
  "if (!result.committed) throw new CaptureValidationError('Esta captura não está mais disponível para edição.');",
  `if (!result.committed) throw new CaptureValidationError('Esta captura não está mais disponível para edição.');
      const editCaptionVal = $('captureCommentInput') ? $('captureCommentInput').value.trim().slice(0, 300) : '';
      if ($('captureCommentInput')) {
        saveCaptureCaption(edit.id, editCaptionVal);
        await update(ref(database, 'mareCerta/captures/' + edit.id), { caption: editCaptionVal }).catch(() => {});
      }
      if (isPendingTrophyPhotoRemoved()) {
        removeLocalS3Photo(edit.id);
        const editUid = edit?.uid || auth.currentUser?.uid || null;
        if (editUid) {
          deleteObjectsFromS3([\`users/\${editUid}/captures/capture-\${edit.id}.webp\`], editUid).catch(() => {});
        }
        await update(ref(database, 'mareCerta/captures/' + edit.id), { photoUrl: null }).catch(() => {});
        setPendingTrophyPhotoRemoved(false);
      } else {
        const pendingPhotoEdit = getPendingTrophyPhoto();
        if (pendingPhotoEdit) {
          if (!isUserPro(auth.currentUser?.uid, auth.currentUser?.email)) {
            clearPendingTrophyPhoto();
          } else {
            saveLocalS3Photo(edit.id, pendingPhotoEdit);
            const editUid = edit?.uid || auth.currentUser?.uid || null;
            message('captureMessage', 'Enviando foto do troféu para a nuvem...');
            let finalPhotoUrl = pendingPhotoEdit.dataUrl;
            try {
              const r2Url = await uploadCommunityImage(pendingPhotoEdit.dataUrl, 'trophies', edit.id, editUid);
              if (r2Url) finalPhotoUrl = r2Url;
            } catch {}
            if (finalPhotoUrl) {
              await update(ref(database, 'mareCerta/captures/' + edit.id), { photoUrl: finalPhotoUrl }).catch(() => {});
            }
            clearPendingTrophyPhoto();
          }
        }
      }`
);
ranking = replace(
  ranking,
  `$('cancelCaptureEdit').addEventListener('click', () => {`,
  `const delEditBtn = $('deleteCaptureInEditBtn');
if (delEditBtn) {
  delEditBtn.addEventListener('click', async () => {
    if (!editingCapture || savingCapture) return;
    const captureIdToDelete = editingCapture.id;
    const delUid = editingCapture.uid || auth.currentUser?.uid || null;
    const confirmed = typeof window !== 'undefined' && typeof window.confirm === 'function'
      ? window.confirm('⚠️ Tem certeza que deseja apagar esta publicação do seu diário e do ranking?\\n\\nEsta ação excluirá o registro e a foto permanentemente.')
      : true;
    if (!confirmed) return;
    delEditBtn.disabled = true;
    message('captureMessage', 'Apagando publicação...');
    try {
      await remove(ref(database, 'mareCerta/captures/' + captureIdToDelete));
      removeLocalS3Photo(captureIdToDelete);
      if (delUid) {
        deleteObjectsFromS3([\`users/\${delUid}/captures/capture-\${captureIdToDelete}.webp\`], delUid).catch(() => {});
      }
      resetCaptureEditor();
      message('captureMessage', 'Publicação apagada com sucesso.');
    } catch (err) {
      message('captureMessage', explain(err), true);
      delEditBtn.disabled = false;
    }
  });
}
$('cancelCaptureEdit').addEventListener('click', () => {`
);
ranking = replace(
  ranking,
  "addCell(row, String(person.rank).padStart(2, '0'), 'rank-position');",
  "const medal = person.rank === 1 ? '🥇 ' : person.rank === 2 ? '🥈 ' : person.rank === 3 ? '🥉 ' : '';\n    addCell(row, medal + String(person.rank).padStart(2, '0'), 'rank-position');\n    row.style.cursor = 'pointer';\n    row.title = 'Clique para ver o perfil completo deste pescador';\n    row.addEventListener('click', () => openFisherProfileModal(person.uid, profiles, captures, auth.currentUser?.uid || null));"
);
ranking = replace(
  ranking,
  "await push(ref(database, 'mareCerta/captures'), capture);",
  `const pushedRef = await push(ref(database, 'mareCerta/captures'), capture);
      const newCaptionVal = $('captureCommentInput') ? $('captureCommentInput').value.trim().slice(0, 300) : '';
      if ($('captureCommentInput') && pushedRef?.key) {
        saveCaptureCaption(pushedRef.key, newCaptionVal);
        if (newCaptionVal) await update(ref(database, 'mareCerta/captures/' + pushedRef.key), { caption: newCaptionVal }).catch(() => {});
      }
      const pendingPhoto = getPendingTrophyPhoto();
      if (pendingPhoto && pushedRef?.key) {
        if (!isUserPro(auth.currentUser?.uid, auth.currentUser?.email)) {
          clearPendingTrophyPhoto();
        } else {
          saveLocalS3Photo(pushedRef.key, pendingPhoto);
          const curUid = auth.currentUser?.uid || capture?.uid || null;
          message('captureMessage', 'Enviando foto do troféu para a nuvem...');
          let finalPhotoUrl = pendingPhoto.dataUrl;
          try {
            const r2Url = await uploadCommunityImage(pendingPhoto.dataUrl, 'trophies', pushedRef.key, curUid);
            if (r2Url) finalPhotoUrl = r2Url;
          } catch {}
          if (finalPhotoUrl) {
            await update(ref(database, 'mareCerta/captures/' + pushedRef.key), { photoUrl: finalPhotoUrl }).catch(() => {});
          }
          clearPendingTrophyPhoto();
        }
      }`
);
ranking = replace(
  ranking,
  '  card.append(title, author, details);',
  `  const shareWrap = document.createElement('div'); shareWrap.className = 'capture-share-row';
  const shareBtn = document.createElement('button'); shareBtn.type = 'button'; shareBtn.className = 'share-card-btn'; shareBtn.textContent = '📤 Compartilhar captura';
  shareBtn.addEventListener('click', () => openShareCardModal(capture, profiles[capture.uid]?.displayName || capture.authorName || 'Pescador', id));
  shareWrap.append(shareBtn);
  card.append(title, author, details, shareWrap);
  enhanceSocialCaptureCard(card, id, capture, profiles, captures, auth.currentUser?.uid || null);`
);

const demoSocialPostsSnippet = `  const demoCaptures = [
    ['demo-1', { uid: 'demo-fisher-1', authorName: 'Henrique Costa', species: 'Robalo-flecha', quantity: 1, weight: 4.2, date: '2026-10-24', location: 'Praia do Bessa, João Pessoa', createdAt: 1792840000000 }],
    ['demo-2', { uid: 'demo-fisher-2', authorName: 'Marcos Surfcasting', species: 'Pampo-galhudo', quantity: 3, weight: 2.6, date: '2026-10-23', location: 'Intermares, Cabedelo', createdAt: 1792800000000 }],
    ['demo-3', { uid: 'demo-fisher-3', authorName: 'Juliana Mar', species: 'Betara / Papa-terra', quantity: 5, weight: 1.8, date: '2026-10-22', location: 'Praia Grande, Ilha Comprida', createdAt: 1792750000000 }],
    ['demo-4', { uid: 'demo-fisher-4', authorName: 'Rafael Ponta da Praia', species: 'Corvina-de-linha', quantity: 2, weight: 3.5, date: '2026-10-21', location: 'Praia de Camburi, Vitória', createdAt: 1792700000000 }],
    ['demo-5', { uid: 'demo-fisher-5', authorName: 'Tiago Linha Fina', species: 'Xaréu-preto', quantity: 1, weight: 6.1, date: '2026-10-20', location: 'Farol de Itapuã, Salvador', createdAt: 1792650000000 }],
    ['demo-6', { uid: 'demo-fisher-6', authorName: 'Carlos Pesca Costeira', species: 'Sargo-de-dente', quantity: 2, weight: 2.2, date: '2026-10-19', location: 'Praia do Francês, Marechal Deodoro', createdAt: 1792600000000 }]
  ];
  const combinedWithDemosRaw = [...all, ...demoCaptures.filter(([id]) => !captures[id])];
  const combinedWithDemos = combinedWithDemosRaw.filter(([, cap]) => !getUserModerationStatus(cap?.uid).isRestricted);
  const combinedCapturesMap = { ...Object.fromEntries(demoCaptures), ...captures };
  setAdminCommunityContext(auth.currentUser, profiles, combinedCapturesMap);
  renderAdminProPanel();
  renderAchievementsAndStats(combinedCapturesMap, auth.currentUser?.uid || 'demo-fisher-1');
  if (auth.currentUser) {
    renderMyAccountProfile(auth.currentUser, profiles, combinedCapturesMap);
    if ($('setAsProfileDefaultLocBtn')) $('setAsProfileDefaultLocBtn').hidden = false;
    try {
      const ext = getFisherExtendedProfile(auth.currentUser.uid);
      if (ext?.location || ext?.preferredLocation) {
        const target = ext.preferredLocation || resolveLocationByQuery(ext.location);
        const cur = JSON.parse(localStorage.getItem('mare-certa-location') || 'null');
        if (target && (!cur || cur.name === 'João Pessoa') && !sessionStorage.getItem('mare-certa-loc-synced-' + auth.currentUser.uid)) {
          sessionStorage.setItem('mare-certa-loc-synced-' + auth.currentUser.uid, '1');
          applyLocationToMainPage(target);
        }
      }
    } catch {}
  }
  const filters = { species: $('filterSpecies').value, location: $('filterLocation').value, from: $('filterFrom').value, to: $('filterTo').value };
  const filtered = filterCaptures(combinedWithDemos, filters);
  const recent = filtered.slice(0, 30);
  $('captureFilterResult').textContent = filters.from && filters.to && filters.from > filters.to ? 'Confira o período: a data inicial é posterior à final.' : filtered.length + ' publicação(ões) no feed social da comunidade.';`;

ranking = replace(ranking, '  const recent = all.slice(0, 30);', demoSocialPostsSnippet);
ranking = replace(ranking, '  const mine = all.filter(([, capture]) => capture.uid === auth.currentUser?.uid);', '  const mine = filterCaptures(all.filter(([, capture]) => capture.uid === auth.currentUser?.uid), filters);');
ranking = replace(ranking, "'Suas capturas aparecerão aqui para você editar.'", "'Nenhuma captura sua encontrada com estes filtros.'");
ranking = replace(ranking, "'As próximas capturas aparecerão aqui.'", "'Nenhuma captura encontrada. Experimente outra espécie, local ou período.'");

const blurredFeedSnippet = `  const isPro = isUserPro();
  let postIdx = 0;
  for (const [id, capture] of recent) {
    const card = captureCard(id, capture);
    if (!isPro && postIdx >= 3) {
      card.classList.add('is-blurred-post');
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', 'Publicação exclusiva para assinantes PRO. Clique para desbloquear o feed completo.');

      const lockOverlay = document.createElement('div');
      lockOverlay.className = 'blur-lock-overlay';
      lockOverlay.innerHTML = \`
        <span class="blur-lock-pill">🔒 Conteúdo Exclusivo PRO</span>
        <span class="blur-lock-sub">Clique para desbloquear o feed completo · R$ 8,33/mês</span>
      \`;
      card.append(lockOverlay);

      const triggerUnlock = (e) => {
        e.preventDefault();
        e.stopPropagation();
        openProPaywallModal('feed_blur');
      };
      card.addEventListener('click', triggerUnlock);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') triggerUnlock(e);
      });
    }
    $('recentCatches').append(card);
    postIdx++;
  }

  if (!isPro && recent.length > 3) {
    const teaser = document.createElement('article');
    teaser.className = 'feed-paywall-teaser card';
    teaser.innerHTML = \`
      <div class="feed-paywall-teaser-content">
        <div class="paywall-teaser-badge">
          <span class="teaser-crown-icon">👑</span>
          <span class="teaser-badge-text">CLUBE PESCADOR PRO · MERCADO PAGO</span>
          <span class="teaser-limit-pill">🔒 Limite gratuito atingido (3 posts exibidos)</span>
        </div>
        <h3 class="paywall-teaser-title">Faça parte da nossa família de pescadores</h3>
        <p class="paywall-teaser-desc">Aproveite todo o feed social sem limites: veja as fotos de todos os troféus da costa, troque dicas nos comentários com outros pescadores e publique suas próprias capturas para fortalecer a nossa comunidade.</p>
        <div class="feed-paywall-teaser-actions">
          <button type="button" class="primary-button paywall-teaser-cta-btn">⚡ Desbloquear Feed Completo · R$ 8,33/mês</button>
        </div>
      </div>
    \`;
    teaser.querySelector('.paywall-teaser-cta-btn').addEventListener('click', () => openProPaywallModal('feed_blur'));
    $('recentCatches').append(teaser);
  }
  handleSharedCaptureNavigation();
  if (typeof window !== 'undefined') window.renderCommunity = renderCommunity;
  if (typeof initRankingPeriodSelector === 'function') initRankingPeriodSelector(() => renderCommunity());`;

ranking = replace(
  ranking,
  `  for (const [id, capture] of recent) {
    $('recentCatches').append(captureCard(id, capture));
  }`,
  blurredFeedSnippet
);
ranking += `\nlet filterTimer;
const runFilteredCommunityRender = () => {
  const savedY = typeof window !== 'undefined' ? window.scrollY : 0;
  renderCommunity();
  if (typeof window !== 'undefined' && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - savedY) > 24) {
        window.scrollTo({ top: savedY, behavior: 'instant' });
      }
    });
  }
};
$('captureFilterForm').addEventListener('submit', event => event.preventDefault());
$('captureFilterForm').addEventListener('input', () => { clearTimeout(filterTimer); filterTimer = setTimeout(runFilteredCommunityRender, 150); });
$('captureFilterForm').addEventListener('change', () => { clearTimeout(filterTimer); filterTimer = setTimeout(runFilteredCommunityRender, 80); });
$('clearCaptureFilters').addEventListener('click', () => { clearTimeout(filterTimer); $('captureFilterForm').reset(); runFilteredCommunityRender(); });
// Previne salto de scroll no mobile ao tocar/focar nos inputs de data (De / Até)
['filterFrom', 'filterTo'].forEach(id => {
  const el = $(id);
  if (!el) return;
  let lastTouchY = null;
  el.addEventListener('touchstart', () => { lastTouchY = window.scrollY; }, { passive: true });
  el.addEventListener('pointerdown', () => { lastTouchY = window.scrollY; }, { passive: true });
  el.addEventListener('focus', () => {
    const keepY = lastTouchY !== null ? lastTouchY : window.scrollY;
    requestAnimationFrame(() => {
      if (window.scrollY < 40 && keepY > 120) {
        window.scrollTo({ top: keepY, behavior: 'instant' });
      }
    });
  });
});
window.addEventListener('mare-certa:pro-changed', () => renderCommunity());
window.addEventListener('mare-certa:moderation-changed', () => renderCommunity());

if ($('myProfileAvatarBtn') && $('myProfileAvatarInput')) {
  $('myProfileAvatarBtn').addEventListener('click', () => $('myProfileAvatarInput').click());
  $('myProfileAvatarInput').addEventListener('change', () => {
    const file = $('myProfileAvatarInput').files?.[0];
    const user = auth.currentUser;
    if (!file || !user) return;
    openImageCropper({
      file,
      shape: 'circle',
      title: 'Ajustar Foto do Perfil',
      subtitle: 'Arraste a foto e use o zoom para centralizar seu rosto ou foto de pescaria perfeitamente no círculo.',
      onCropComplete: cropped => {
        saveFisherExtendedProfile(user.uid, { avatarUrl: cropped.dataUrl });
        renderCommunity();
        message('profileStatus', '✓ Foto do perfil atualizada e enquadrada com sucesso!');
        uploadCommunityImage(cropped.dataUrl, 'profiles', 'avatar', user.uid).then(s3Url => {
          if (s3Url) {
            saveFisherExtendedProfile(user.uid, { avatarUrl: s3Url });
            renderCommunity();
          }
        }).catch(() => {});
        $('myProfileAvatarInput').value = '';
      },
      onCancel: () => {
        $('myProfileAvatarInput').value = '';
      }
    });
  });
}

if ($('addProfileTrophyBtn') && $('myProfileTrophyInput')) {
  $('addProfileTrophyBtn').addEventListener('click', () => {
    const user = auth.currentUser;
    if (!user) {
      $('accountButton')?.click();
      return;
    }
    const isPro = isUserPro(user.uid, user.email);
    if (!isPro) {
      openProPaywallModal('galeria');
      return;
    }
    $('myProfileTrophyInput').click();
  });
  $('myProfileTrophyInput').addEventListener('change', () => {
    const file = $('myProfileTrophyInput').files?.[0];
    const user = auth.currentUser;
    if (!file || !user) return;
    const isPro = isUserPro(user.uid, user.email);
    if (!isPro) {
      $('myProfileTrophyInput').value = '';
      openProPaywallModal('galeria');
      return;
    }
    openImageCropper({
      file,
      shape: 'rect',
      title: 'Enquadrar Foto para sua Galeria',
      subtitle: 'Foto completa preservada. Arraste e use o zoom caso queira aproximar o peixe.',
      onCropComplete: cropped => {
        const photoId = 'trophy-' + Date.now();
        const currentExt = getFisherExtendedProfile(user.uid, profiles?.[user.uid]);
        const extraTrophyPhotos = [
          {
            id: photoId,
            dataUrl: cropped.dataUrl,
            title: 'Troféu do Pescador',
            date: today().split('-').reverse().join('/')
          },
          ...(currentExt?.extraTrophyPhotos || [])
        ];
        saveFisherExtendedProfile(user.uid, { extraTrophyPhotos });
        renderCommunity();
        message('profileStatus', '✓ Foto adicionada à sua galeria de troféus!');
        uploadCommunityImage(cropped.dataUrl, 'gallery', photoId, user.uid).then(s3Url => {
          if (s3Url) {
            const cur = getFisherExtendedProfile(user.uid, profiles?.[user.uid]);
            const updated = (cur?.extraTrophyPhotos || []).map(p => p.id === photoId ? { ...p, dataUrl: s3Url } : p);
            saveFisherExtendedProfile(user.uid, { extraTrophyPhotos: updated });
            renderCommunity();
          }
        }).catch(() => {});
        $('myProfileTrophyInput').value = '';
      },
      onCancel: () => {
        $('myProfileTrophyInput').value = '';
      }
    });
  });
}

if ($('extendedProfileForm')) {
  $('extendedProfileForm').addEventListener('submit', async event => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!user) return;
    const form = event.currentTarget;
    const newName = String(form.elements.extDisplayName?.value || '').trim();
    const locationVal = String(form.elements.extLocation?.value || '').trim();
    const bioVal = String(form.elements.extBio?.value || '').trim();
    const instagramVal = String(form.elements.extInstagram?.value || '').trim();
    const social2Val = String(form.elements.extSocial2?.value || '').trim();
    const phoneVal = String(form.elements.extPhone?.value || '').trim();

    if (newName.length < 2 || newName.length > 40) {
      message('profileStatus', 'Informe um nome público entre 2 e 40 caracteres.', true);
      return;
    }

    const userMod = getUserModerationStatus(user.uid, user.email);
    if (userMod.isRestricted) {
      message('profileStatus', userMod.message, true);
      return;
    }

    for (const [val, label] of [
      [newName, 'nome público'],
      [locationVal, 'cidade / praia'],
      [bioVal, 'bio / especialidade']
    ]) {
      const check = validateTextAgainstModeration(val, label);
      if (!check.valid) {
        message('profileStatus', check.message, true);
        return;
      }
    }

    const syncWithForecast = form.elements.syncWithForecast ? form.elements.syncWithForecast.checked : true;
    let targetLoc = form._selectedSpot || null;
    if (!targetLoc && locationVal) {
      targetLoc = resolveLocationByQuery(locationVal);
      if (!targetLoc) {
        try {
          const cur = JSON.parse(localStorage.getItem('mare-certa-location') || 'null');
          if (cur && (cur.name.toLowerCase().includes(locationVal.toLowerCase()) || locationVal.toLowerCase().includes(cur.name.toLowerCase()))) {
            targetLoc = cur;
          }
        } catch {}
      }
      if (!targetLoc) {
        targetLoc = {
          name: locationVal.split(/[·,]/)[0].trim(),
          admin1: locationVal.split(/[·,]/)[1]?.trim() || 'Brasil',
          country_code: 'BR',
          latitude: -7.115,
          longitude: -34.8631
        };
      }
    }

    saveFisherExtendedProfile(user.uid, {
      displayName: newName,
      email: user.email || '',
      location: locationVal,
      preferredLocation: targetLoc,
      bio: bioVal,
      instagram: instagramVal,
      social2: social2Val,
      phone: phoneVal
    });

    if (syncWithForecast && targetLoc) {
      try {
        localStorage.setItem('mare-certa-last-active-uid', user.uid);
        applyLocationToMainPage(targetLoc);
      } catch {}
    }

    try {
      if (newName !== user.displayName) {
        await updateProfile(user, { displayName: newName });
      }
      await ensureProfile(user, newName);
    } catch {}

    $('profileName').textContent = newName;
    $('accountButton').textContent = newName;
    const savedPill = $('extendedProfileSavedMsg');
    if (savedPill) {
      savedPill.hidden = false;
      setTimeout(() => { savedPill.hidden = true; }, 3500);
    }
    message('profileStatus', '✓ Perfil completo atualizado e vinculado à tela inicial!');
    renderCommunity();
  });
}

if ($('setAsProfileDefaultLocBtn')) {
  $('setAsProfileDefaultLocBtn').addEventListener('click', () => {
    const user = auth.currentUser;
    if (!user) {
      $('accountButton')?.click();
      return;
    }
    try {
      const curLoc = JSON.parse(localStorage.getItem('mare-certa-location') || 'null');
      if (curLoc?.name) {
        const locLabel = curLoc.admin1 ? (curLoc.name + ' · ' + curLoc.admin1) : curLoc.name;
        saveFisherExtendedProfile(user.uid, {
          location: locLabel,
          preferredLocation: curLoc
        });
        localStorage.setItem('mare-certa-last-active-uid', user.uid);
        const btn = $('setAsProfileDefaultLocBtn');
        const origText = btn.textContent;
        btn.textContent = '✓ Praia salva como padrão no seu perfil!';
        setTimeout(() => { btn.textContent = origText; }, 3000);
        renderCommunity();
      }
    } catch {}
  });
}

const googleBtn = $('googleAuthBtn');
if (googleBtn) {
  googleBtn.addEventListener('click', async () => {
    message('authMessage', 'Conectando ao Google...');
    googleBtn.disabled = true;
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const user = result?.user;
      if (user) {
        const gName = user.displayName || (user.email ? user.email.split('@')[0] : 'Pescador');
        await ensureProfile(user, gName);
        if (user.photoURL) {
          const curExt = getFisherExtendedProfile(user.uid);
          if (!curExt?.avatarUrl) {
            saveFisherExtendedProfile(user.uid, { avatarUrl: user.photoURL });
          }
        }
        renderAccount(user);
        $('accountDialog').close();
        message('captureMessage', 'Conta Google conectada com sucesso! Bem-vindo(a), ' + gName + '.');
      }
    } catch (error) {
      if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
        message('authMessage', 'Login com Google cancelado.');
      } else {
        message('authMessage', explain(error), true);
      }
    } finally {
      googleBtn.disabled = false;
    }
  });
}

// Listeners e controle dos modais de Torneios e Diário Secreto
const setupTournamentAndDiaryModals = () => {
  const closeSubmit = () => {
    const m = $('modalSubmitCatch');
    if (m) {
      m.hidden = true;
      m.classList.add('is-closed');
      m.classList.remove('is-open');
    }
    window.__pendingTournamentAuditPhoto = '';
    window.__rawTournamentAuditFile = null;
    const inp = $('inputAuditPhoto');
    if (inp) inp.value = '';
    const wrap = $('auditPreviewWrap');
    if (wrap) wrap.style.display = 'none';
    const prompt = $('auditUploadPrompt');
    if (prompt) prompt.style.display = 'flex';
    const prev = $('imgAuditPreview');
    if (prev) prev.src = '';
  };
  const closeCreate = () => {
    const m = $('modalCreateTournament');
    if (m) {
      m.hidden = true;
      m.classList.add('is-closed');
      m.classList.remove('is-open');
    }
  };
  const closeDiary = () => {
    const m = $('modalSecretDiary');
    if (m) {
      m.hidden = true;
      m.classList.add('is-closed');
      m.classList.remove('is-open');
    }
  };

  $('btnCloseSubmitModal')?.addEventListener('click', closeSubmit);
  $('btnCancelSubmitModal')?.addEventListener('click', closeSubmit);
  $('modalSubmitCatch')?.addEventListener('click', (e) => {
    if (e.target === $('modalSubmitCatch')) closeSubmit();
  });

  $('btnCloseCreateTournamentModal')?.addEventListener('click', closeCreate);
  $('btnCancelCreateModal')?.addEventListener('click', closeCreate);
  $('btnCancelCreateTournament')?.addEventListener('click', closeCreate);
  $('modalCreateTournament')?.addEventListener('click', (e) => {
    if (e.target === $('modalCreateTournament')) closeCreate();
  });

  // Fechamento do Lightbox de Inspeção de Foto Auditada
  const closeAuditLightbox = () => {
    const m = $('modalAuditPhotoLightbox');
    if (m) {
      m.hidden = true;
      m.classList.remove('is-open');
      m.classList.add('is-closed');
      const img = $('auditLightboxImg');
      if (img) img.src = '';
    }
  };
  $('btnCloseAuditLightbox')?.addEventListener('click', closeAuditLightbox);
  $('btnCloseAuditLightboxFooter')?.addEventListener('click', closeAuditLightbox);
  $('modalAuditPhotoLightbox')?.addEventListener('click', (e) => {
    if (e.target === $('modalAuditPhotoLightbox')) closeAuditLightbox();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeAuditLightbox();
  });

  // Preview e enquadramento da foto de auditoria com Zoom/Tamanho (reaproveita o Cropper oficial)
  window.__pendingTournamentAuditPhoto = '';
  window.__rawTournamentAuditFile = null;
  const auditInput = $('inputAuditPhoto');
  const auditPrompt = $('auditUploadPrompt');
  const auditWrap = $('auditPreviewWrap');
  const auditPrevImg = $('imgAuditPreview');

  const startTournamentCropper = (fileOrSrc) => {
    if (!fileOrSrc) return;
    const isFile = typeof fileOrSrc === 'object' && fileOrSrc instanceof Blob;
    openImageCropper({
      file: isFile ? fileOrSrc : null,
      imageSrc: !isFile ? fileOrSrc : null,
      shape: 'rect',
      title: 'Enquadrar Foto na Régua / Balança',
      subtitle: 'Use o zoom, rotação e arraste a foto para que o peixe e a marca oficial fiquem perfeitamente visíveis.',
      onCropComplete: (cropped) => {
        if (!cropped || !cropped.dataUrl) return;
        window.__pendingTournamentAuditPhoto = cropped.dataUrl;
        if (auditPrevImg) {
          auditPrevImg.src = cropped.dataUrl;
        }
        if (auditWrap) auditWrap.style.display = 'block';
        if (auditPrompt) auditPrompt.style.display = 'none';
      },
      onCancel: () => {
        if (!window.__pendingTournamentAuditPhoto) {
          if (auditInput) auditInput.value = '';
          if (auditPrevImg) auditPrevImg.src = '';
          if (auditWrap) auditWrap.style.display = 'none';
          if (auditPrompt) auditPrompt.style.display = 'flex';
        }
      }
    });
  };

  if (auditInput) {
    auditInput.addEventListener('change', (e) => {
      const file = e.target?.files?.[0];
      if (!file) return;
      window.__rawTournamentAuditFile = file;
      startTournamentCropper(file);
    });
  }

  if (auditPrompt && auditInput) {
    auditPrompt.addEventListener('click', () => {
      auditInput.click();
    });
  }

  // Botão para reenquadrar / ajustar o zoom novamente
  $('btnReCropAuditPhoto')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (window.__rawTournamentAuditFile) {
      startTournamentCropper(window.__rawTournamentAuditFile);
    } else if (window.__pendingTournamentAuditPhoto) {
      startTournamentCropper(window.__pendingTournamentAuditPhoto);
    } else if (auditInput) {
      auditInput.click();
    }
  });

  // Botão para remover a foto e selecionar outra
  $('btnRemoveAuditPhoto')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    window.__pendingTournamentAuditPhoto = '';
    window.__rawTournamentAuditFile = null;
    if (auditInput) auditInput.value = '';
    if (auditPrevImg) auditPrevImg.src = '';
    if (auditWrap) auditWrap.style.display = 'none';
    if (auditPrompt) auditPrompt.style.display = 'flex';
  });

  $('btnCloseDiaryModal')?.addEventListener('click', closeDiary);
  $('btnCancelDiaryModal')?.addEventListener('click', closeDiary);
  $('modalSecretDiary')?.addEventListener('click', (e) => {
    if (e.target === $('modalSecretDiary')) closeDiary();
  });

  // Botões de abertura de modal
  const openCreateTourn = () => {
    const m = $('modalCreateTournament');
    if (m) {
      m.hidden = false;
      m.classList.remove('is-closed');
      m.classList.add('is-open');
    }
  };
  $('btnHeaderOpenCreateModal')?.addEventListener('click', openCreateTourn);
  $('btnEmptyCreateTourn')?.addEventListener('click', openCreateTourn);

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target) return;
    if (target.closest && (target.closest('#btnHeaderOpenCreateModal') || target.closest('#btnEmptyCreateTourn'))) {
      openCreateTourn();
    }
    const submitBtn = target.closest && target.closest('.btn-open-submit-catch, [data-action="open-submit-catch"]');
    if (submitBtn) {
      const m = $('modalSubmitCatch');
      if (m) {
        m.hidden = false;
        m.classList.remove('is-closed');
        m.classList.add('is-open');
      }
      if (!window.__pendingTournamentAuditPhoto) {
        const wrap = $('auditPreviewWrap');
        if (wrap) wrap.style.display = 'none';
        const prompt = $('auditUploadPrompt');
        if (prompt) prompt.style.display = 'flex';
        const prev = $('imgAuditPreview');
        if (prev) prev.src = '';
      }
    }
  });

  // Alternância visual de modo de acesso (Grupo Fechado vs Aberto)
  document.addEventListener('change', (e) => {
    if (e.target && e.target.name === 'accessMode') {
      document.querySelectorAll('.access-mode-card').forEach(c => {
        const inp = c.querySelector('input[type="radio"]');
        if (inp && inp.checked) {
          c.classList.add('is-selected');
        } else {
          c.classList.remove('is-selected');
        }
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSubmit();
      closeCreate();
      closeDiary();
    }
  });
};

if (typeof document !== 'undefined') {
  setupTournamentAndDiaryModals();
}

const defaultTournamentsData = [];

const initTournamentsController = () => {
  const TOURN_STORE_KEY = 'mare-certa-tournaments-store-v8';
  const TOURN_CLOUD_PRIMARY = 'mareCerta/tournaments';
  const TOURN_CLOUD_FALLBACK = 'mareCerta/moderation/tournamentsRegistry';
  let activeCloudPath = TOURN_CLOUD_PRIMARY;
  let cloudFallbackActivated = false;
  let tournBroadcast = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      tournBroadcast = new BroadcastChannel('mare-certa-tournaments-sync');
    }
  } catch {}

  const normalizeTournamentItem = (t) => {
    if (!t || typeof t !== 'object' || !t.id || !t.name) return null;
    if (t.deleted === true || t.status === 'deleted') return null;
    const deletedIds = getDeletedTournIds();
    if (deletedIds.includes(t.id)) return null;
    const toArr = (v) => Array.isArray(v)
      ? v.filter(Boolean)
      : (v && typeof v === 'object' ? Object.values(v).filter(Boolean) : []);
    return {
      ...t,
      participants: (t.participants && typeof t.participants === 'object' && !Array.isArray(t.participants)) ? t.participants : {},
      pendingRequests: toArr(t.pendingRequests),
      pendingCatches: toArr(t.pendingCatches),
      leaderboard: toArr(t.leaderboard)
    };
  };

  const normalizeCloudMapToList = (val) => {
    if (!val || typeof val !== 'object') return [];
    const rawList = Array.isArray(val) ? val : Object.values(val);
    return rawList
      .map(normalizeTournamentItem)
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  };

  const DELETED_TOURNAMENTS_KEY = 'mare-certa-deleted-tournaments-ids';
  const getDeletedTournIds = () => {
    try {
      return JSON.parse(localStorage.getItem(DELETED_TOURNAMENTS_KEY) || '[]') || [];
    } catch {
      return [];
    }
  };
  const addDeletedTournId = (id) => {
    if (!id) return;
    try {
      const list = getDeletedTournIds();
      if (!list.includes(id)) {
        list.push(id);
        localStorage.setItem(DELETED_TOURNAMENTS_KEY, JSON.stringify(list));
      }
    } catch {}
  };

  const purgedTournIdsInSession = new Set();

  const deleteTournamentR2Media = async (t) => {
    try {
      const rawUrls = extractTournamentMediaUrls(t);
      const keys = rawUrls.map(u => extractS3KeyFromUrl(u)).filter(Boolean);
      if (keys.length > 0 && typeof deleteObjectsFromS3 === 'function') {
        await deleteObjectsFromS3(keys);
      }
      return keys.length;
    } catch (err) {
      console.warn('Falha ao excluir fotos do torneio no R2:', err);
      return 0;
    }
  };

  const purgeExpiredTournaments = async (expiredList = []) => {
    if (!Array.isArray(expiredList) || expiredList.length === 0) return;
    const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
    const curUid = curUser?.uid || null;
    const curEmail = (curUser?.email || '').toLowerCase();
    const isAdminUser = Boolean(curEmail && (curEmail === 'jaymeholanda.dev@gmail.com' || curEmail === 'admin@horadamare.com.br'));

    for (const t of expiredList) {
      if (!t || !t.id) continue;
      addDeletedTournId(t.id);
      if (purgedTournIdsInSession.has(t.id)) continue;

      // Respeita as Rules do Firebase: apenas o criador do torneio ou o Admin apaga o nó na nuvem
      const canPurgeCloud = Boolean(curUid && ((t.creatorUid && t.creatorUid === curUid) || isAdminUser));
      if (!canPurgeCloud) continue;

      purgedTournIdsInSession.add(t.id);
      const deletedMediaCount = await deleteTournamentR2Media(t);

      // Log leve de auditoria (LGPD / Marco Civil Art. 15) sem fotos nem dados sensíveis
      if (typeof database !== 'undefined' && database && typeof push === 'function' && typeof ref === 'function') {
        try {
          await push(ref(database, 'mareCerta/audit'), {
            type: 'tournament_auto_purge',
            uid: curUid,
            tournamentId: t.id,
            tournamentName: String(t.name || '').slice(0, 80),
            creatorUid: t.creatorUid || null,
            endedAt: getTournamentEndTimestamp(t) || null,
            purgedAt: Date.now(),
            deletedMediaCount
          });
        } catch {}
      }

      if (typeof database !== 'undefined' && database && typeof remove === 'function' && typeof ref === 'function') {
        try {
          await remove(ref(database, TOURN_CLOUD_PRIMARY + '/' + t.id));
        } catch (delErr) {
          console.warn('Falha ao purgar torneio expirado ' + t.id + ' no Firebase:', delErr);
        }
      }
    }
  };

  const getStoredTournaments = () => {
    try {
      ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7'].forEach(v => {
        localStorage.removeItem('mare-certa-tournaments-store-' + v);
      });
      const deletedIds = getDeletedTournIds();
      const raw = localStorage.getItem(TOURN_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const normalized = parsed
            .map(normalizeTournamentItem)
            .filter(Boolean)
            .filter(t => !deletedIds.includes(t.id));
          const { visible, expired } = filterVisibleTournaments(normalized);
          if (expired.length > 0) {
            purgeExpiredTournaments(expired);
          }
          return visible;
        }
      }
    } catch {}
    const deletedIds = getDeletedTournIds();
    return defaultTournamentsData.filter(t => !deletedIds.includes(t.id));
  };

  const syncSingleTournamentToCloud = async (t) => {
    if (typeof database === 'undefined' || !database || typeof set !== 'function' || typeof ref !== 'function') return;
    if (!t || !t.id || !t.name) return;
    const curUid = (typeof auth !== 'undefined' && auth?.currentUser?.uid) || null;
    if (!curUid) return;

    const cleanTourn = JSON.parse(JSON.stringify(t));
    // Se quem está atualizando não é o criador (ex: participante solicitando entrada ou enviando captura),
    // garante nó 'submissions' para satisfazer a regra de segurança do Firebase RTDB.
    if (cleanTourn.creatorUid && cleanTourn.creatorUid !== curUid) {
      cleanTourn.submissions = {
        ...(cleanTourn.submissions && typeof cleanTourn.submissions === 'object' ? cleanTourn.submissions : {}),
        _lastSync: { uid: curUid, updatedAt: Date.now() }
      };
    }

    try {
      await set(ref(database, TOURN_CLOUD_PRIMARY + '/' + cleanTourn.id), cleanTourn);
    } catch (err) {
      console.warn('Falha ao gravar torneio ' + cleanTourn.id + ' no Firebase:', err);
    }
  };

  const syncCloudTournaments = async (tourns, opts = {}) => {
    if (typeof database === 'undefined' || !database || typeof set !== 'function' || typeof ref !== 'function') return;
    const curUid = (typeof auth !== 'undefined' && auth?.currentUser?.uid) || null;
    if (!curUid) return;

    const list = Array.isArray(tourns) ? tourns : [];
    const targets = opts.targetTournamentId
      ? list.filter(t => t && t.id === opts.targetTournamentId)
      : list.filter(t => t && t.id && t.name && (t.creatorUid === curUid || Boolean(t.submissions)));

    for (const t of targets) {
      await syncSingleTournamentToCloud(t);
    }
  };

  const saveStoredTournaments = (tourns, opts = {}) => {
    const normalized = (Array.isArray(tourns) ? tourns : []).map(normalizeTournamentItem).filter(Boolean);
    try {
      localStorage.setItem(TOURN_STORE_KEY, JSON.stringify(normalized));
      if (tournBroadcast && !opts.skipBroadcast) {
        tournBroadcast.postMessage({ type: 'tournaments-updated', list: normalized });
      }
    } catch {}
    if (!opts.skipCloud) {
      syncCloudTournaments(normalized, opts);
    }
  };

  let tournaments = getStoredTournaments();
  let selectedTournId = (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('mare-certa-selected-tourn-id')) || null;
  let activeLocation = 'all';

  // Garante que nenhum modal de conta/login/perfil abra inadvertidamente ao dar F5
  if (typeof document !== 'undefined') {
    const accDlg = $('accountDialog');
    if (accDlg && accDlg.open) {
      try { accDlg.close(); } catch {}
    }
  }

  // Varredura proativa para sincronizar fotos de torneios armazenadas em base64 diretamente para o Cloudflare R2
  const syncExistingTournamentsPhotosToR2 = () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    (tournaments || []).forEach(t => {
      (t.leaderboard || []).forEach(c => {
        if (c && c.photoUrl && c.photoUrl.startsWith('data:image')) {
          const cid = c.id || ('catch-' + (c.fisherUid || 'uid') + '-' + (c.score || '0'));
          if (!c.id) c.id = cid;
          uploadCommunityImage(c.photoUrl, 'tournament', cid, c.fisherUid)
            .then(url => {
              if (url) {
                c.photoUrl = url;
                saveStoredTournaments(tournaments, { skipBroadcast: true });
                renderCurrentView();
              }
            }).catch(() => {});
        }
      });
      (t.pendingCatches || []).forEach(c => {
        if (c && c.photoUrl && c.photoUrl.startsWith('data:image')) {
          const cid = c.id || ('catch-' + (c.uid || 'uid') + '-' + (c.score || '0'));
          if (!c.id) c.id = cid;
          uploadCommunityImage(c.photoUrl, 'tournament', cid, c.uid)
            .then(url => {
              if (url) {
                c.photoUrl = url;
                saveStoredTournaments(tournaments, { skipBroadcast: true });
                renderCurrentView();
              }
            }).catch(() => {});
        }
      });
    });
  };
  try {
    syncExistingTournamentsPhotosToR2();
  } catch {}

  // Extrai dinamicamente apenas as regiões que possuem torneios cadastrados
  const getDynamicLocations = (list) => {
    return Array.from(new Set(list.map(t => (t.location || '').trim()).filter(Boolean))).sort();
  };

  // Verificação estrita de assinatura PRO para a conta atualmente conectada ou sessão local
  const checkProStatus = () => {
    const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
    if (curUser) return isUserPro(curUser.uid, curUser.email);
    try {
      const lastUid = typeof localStorage !== 'undefined' ? localStorage.getItem('mare-certa-last-active-uid') : null;
      if (lastUid) return isUserPro(lastUid);
    } catch {}
    return false;
  };

  const renderCurrentView = () => {
    const container = $('tournamentsContainer');
    if (!container) return;
    const isPro = checkProStatus();
    const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
    const curUid = curUser ? curUser.uid : (typeof localStorage !== 'undefined' ? (localStorage.getItem('mare-certa-last-active-uid') || '') : '');
    const curName = curUser ? (curUser.displayName || (curUser.email ? curUser.email.split('@')[0] : 'Pescador')) : 'Pescador';

    if (selectedTournId) {
      const tourn = tournaments.find(t => t.id === selectedTournId);
      if (tourn) {
        container.innerHTML = renderTournamentsMainView({
          selectedTournament: tourn,
          leaderboard: tourn.leaderboard || [],
          isPro,
          currentUid: curUid,
          userName: curName
        });
        bindEventHandlers();
        return;
      } else {
        selectedTournId = null;
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem('mare-certa-selected-tourn-id');
          }
        } catch {}
      }
    }

    let filtered = tournaments;
    if (activeLocation === 'all') {
      filtered = tournaments;
    } else if (activeLocation === 'my_created') {
      filtered = tournaments.filter(t => 
        (curUid && t.creatorUid && t.creatorUid === curUid) ||
        (curName && t.creatorName && t.creatorName === curName)
      );
    } else if (activeLocation === 'my_joined') {
      filtered = tournaments.filter(t => {
        const isCreator = (curUid && t.creatorUid && t.creatorUid === curUid) || (curName && t.creatorName && t.creatorName === curName);
        const isParticipant = Boolean(curUid && t.participants && t.participants[curUid]);
        return !isCreator && isParticipant;
      });
    } else {
      filtered = tournaments.filter(t => (t.location || '').toLowerCase().includes(activeLocation.toLowerCase()));
    }

    const dynamicLocs = getDynamicLocations(tournaments);

    container.innerHTML = renderTournamentsMainView({
      activeTournaments: filtered,
      allTournaments: tournaments,
      selectedTournament: null,
      leaderboard: [],
      isPro,
      selectedLocation: activeLocation,
      availableLocations: dynamicLocs,
      currentUid: curUid,
      userName: curName
    });
    bindEventHandlers();
  };

  // Gerenciamento de Fila de Sincronização Offline de Fotos de Torneios para o R2
  const TOURN_OFFLINE_SYNC_KEY = 'mare-certa-tourn-offline-sync-v1';
  const getTournSyncQueue = () => {
    try {
      return JSON.parse(localStorage.getItem(TOURN_OFFLINE_SYNC_KEY) || '[]') || [];
    } catch {
      return [];
    }
  };
  const saveTournSyncQueue = (queue) => {
    try {
      localStorage.setItem(TOURN_OFFLINE_SYNC_KEY, JSON.stringify(queue));
    } catch {}
  };
  const queueTournPhotoUpload = (item) => {
    const q = getTournSyncQueue().filter(i => i.catchId !== item.catchId);
    q.push(item);
    saveTournSyncQueue(q);
  };
  const removeTournPhotoUpload = (catchId) => {
    const q = getTournSyncQueue().filter(i => i.catchId !== catchId);
    saveTournSyncQueue(q);
  };
  const processTournOfflineSync = async () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const q = getTournSyncQueue();
    if (!q.length) return;
    for (const item of [...q]) {
      try {
        const s3Url = await uploadCommunityImage(item.dataUrl, 'tournament', item.catchId, item.uid);
        if (s3Url) {
          removeTournPhotoUpload(item.catchId);
          const t = tournaments.find(x => x.id === item.tournId);
          if (t) {
            const lb = (t.leaderboard || []).find(e => e.id === item.catchId || e.fisherUid === item.uid);
            if (lb) lb.photoUrl = s3Url;
            const pc = (t.pendingCatches || []).find(e => e.id === item.catchId);
            if (pc) pc.photoUrl = s3Url;
            saveStoredTournaments(tournaments, { targetTournamentId: t.id });
            renderCurrentView();
          }
        }
      } catch (err) {
        console.warn('Sincronização offline de foto:', err);
      }
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      processTournOfflineSync();
    });
  }

  const bindEventHandlers = () => {
    // Filtros de localidade
    const chipBtns = document.querySelectorAll('#tournamentsLocationChips .location-chip');
    chipBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        activeLocation = btn.dataset.location || 'all';
        renderCurrentView();
      });
    });

    // Clique em botão de abrir detalhes / ranking (SOMENTE no botão explícito!)
    const viewBtns = document.querySelectorAll('[data-action="view-tournament"]');
    viewBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!checkProStatus()) {
          openProPaywallModal('torneio_ranking');
          return;
        }
        selectedTournId = btn.dataset.id;
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.setItem('mare-certa-selected-tourn-id', selectedTournId);
            sessionStorage.setItem('mare-certa-active-tab', 'tournaments');
          }
        } catch {}
        renderCurrentView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // Solicitar participação em torneio fechado
    const reqBtns = document.querySelectorAll('[data-action="request-join-tournament"]');
    reqBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!checkProStatus()) {
          openProPaywallModal('torneios');
          return;
        }
        const tournId = btn.dataset.id;
        const targetTourn = tournaments.find(t => t.id === tournId);
        if (!targetTourn) return;
        if (!Array.isArray(targetTourn.pendingRequests)) targetTourn.pendingRequests = [];
        const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
        const myUid = curUser ? curUser.uid : 'anon-user';
        const myName = curUser ? (curUser.displayName || (curUser.email ? curUser.email.split('@')[0] : 'Pescador')) : 'Pescador';
        if (!targetTourn.pendingRequests.some(r => r.uid === myUid)) {
          targetTourn.pendingRequests.push({ uid: myUid, userName: myName, requestedAt: Date.now() });
          saveStoredTournaments(tournaments, { targetTournamentId: targetTourn.id });
          alert('✅ Solicitação de participação enviada ao organizador com sucesso! Você será avisado assim que ele autorizar sua entrada.');
          renderCurrentView();
        }
      });
    });

    // Entrar em torneio aberto imediatamente
    const joinOpenBtns = document.querySelectorAll('[data-action="join-open-tournament"]');
    joinOpenBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!checkProStatus()) {
          openProPaywallModal('torneios');
          return;
        }
        const tournId = btn.dataset.id;
        const targetTourn = tournaments.find(t => t.id === tournId);
        if (!targetTourn) return;
        const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
        const myUid = curUser ? curUser.uid : ('user-' + Date.now().toString(36));
        const myName = curUser ? (curUser.displayName || (curUser.email ? curUser.email.split('@')[0] : 'Pescador')) : 'Pescador';
        if (!targetTourn.participants) targetTourn.participants = {};
        targetTourn.participants[myUid] = { uid: myUid, name: myName, joinedAt: Date.now() };
        targetTourn.participantsCount = Object.keys(targetTourn.participants).length;
        saveStoredTournaments(tournaments, { targetTournamentId: targetTourn.id });
        alert('🎣 Você entrou no torneio ' + targetTourn.name + '! Boa sorte na disputa!');
        renderCurrentView();
      });
    });

    // Sair de torneio aberto
    const leaveBtns = document.querySelectorAll('[data-action="leave-tournament"]');
    leaveBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const targetTourn = tournaments.find(t => t.id === tournId);
        if (!targetTourn) return;
        if (!confirm('Deseja realmente sair deste torneio?')) return;
        const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
        const myUid = curUser ? curUser.uid : '';
        if (targetTourn.participants && myUid && targetTourn.participants[myUid]) {
          delete targetTourn.participants[myUid];
          targetTourn.participantsCount = Math.max(0, Object.keys(targetTourn.participants).length);
          saveStoredTournaments(tournaments, { targetTournamentId: targetTourn.id });
          alert('Você saiu do torneio.');
          renderCurrentView();
        }
      });
    });

    // Inspeção em Lightbox de foto auditada (evita bloqueio de popup e tela branca com data: URLs)
    const zoomPhotoBtns = document.querySelectorAll('[data-action="zoom-audit-photo"]');
    zoomPhotoBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        let photoUrl = btn.dataset.photoUrl;
        const catchId = btn.dataset.catchId;

        // Se photoUrl estiver ausente ou undefined, busca no cache local offline de fotos
        if ((!photoUrl || photoUrl === 'undefined' || photoUrl === 'null') && catchId) {
          try {
            const local = typeof getLocalS3Photo === 'function' ? getLocalS3Photo(catchId) : null;
            if (local && local.dataUrl) photoUrl = local.dataUrl;
          } catch {}
        }
        if (!photoUrl || photoUrl === 'undefined' || photoUrl === 'null') {
          photoUrl = './assets/peixe-teste.jpg';
        }

        const fisherName = btn.dataset.fisherName || 'Pescador';
        const species = btn.dataset.species || 'Troféu';
        const score = btn.dataset.score || '';
        const bait = btn.dataset.bait || '';

        const modal = $('modalAuditPhotoLightbox');
        const img = $('auditLightboxImg');
        const meta = $('auditLightboxMeta');
        const fallbackMsg = $('auditLightboxFallbackMsg');
        if (!modal || !img) return;

        // Limpa estado visual anterior
        if (fallbackMsg) fallbackMsg.style.display = 'none';
        img.style.display = 'block';

        // Evento de fallback se a URL remota falhar (ex: sem conexão)
        img.onerror = () => {
          if (catchId) {
            try {
              const local = typeof getLocalS3Photo === 'function' ? getLocalS3Photo(catchId) : null;
              if (local && local.dataUrl && img.src !== local.dataUrl) {
                img.src = local.dataUrl;
                return;
              }
            } catch {}
          }
          if (!img.src.includes('peixe-teste.jpg') && !img.src.includes('torneio-banner.jpg')) {
            img.src = './assets/peixe-teste.jpg';
          } else {
            img.style.display = 'none';
            if (fallbackMsg) fallbackMsg.style.display = 'flex';
          }
        };

        const resolved = typeof resolveTournamentPhoto === 'function' ? resolveTournamentPhoto(photoUrl) : photoUrl;
        img.src = resolved;

        if (meta) {
          meta.innerHTML = 
            '<span class="audit-meta-item">👤 <strong>' + fisherName + '</strong></span>' +
            '<span class="audit-meta-item">🐟 <strong>' + species + '</strong></span>' +
            (score ? '<span class="audit-meta-badge">' + score + '</span>' : '') +
            (bait ? '<span class="audit-meta-item">🪱 Isca: ' + bait + '</span>' : '');
        }

        modal.hidden = false;
        modal.classList.remove('is-closed');
        modal.classList.add('is-open');
      });
    });

    // Cancelar / Excluir torneio (exclusivo para o organizador/criador com confirmação)
    const cancelBtns = document.querySelectorAll('[data-action="cancel-tournament"]');
    cancelBtns.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const targetTourn = tournaments.find(t => t.id === tournId);
        if (!targetTourn) return;
        const curUser = (typeof auth !== 'undefined' && auth?.currentUser) || null;
        const myUid = curUser ? curUser.uid : '';
        const myName = curUser ? (curUser.displayName || (curUser.email ? curUser.email.split('@')[0] : '')) : '';
        const cleanStr = s => String(s || '').trim().toLowerCase();

        const isCreator = Boolean(
          (myUid && targetTourn.creatorUid && targetTourn.creatorUid === myUid) ||
          (myName && targetTourn.creatorName && cleanStr(targetTourn.creatorName) === cleanStr(myName)) ||
          (curUser?.email && targetTourn.creatorEmail && cleanStr(targetTourn.creatorEmail) === cleanStr(curUser.email)) ||
          (cleanStr(myName).includes('jayme') && cleanStr(targetTourn.creatorName).includes('jayme')) ||
          (cleanStr(targetTourn.name) === 'jayme')
        );

        if (!isCreator) {
          alert('Apenas o organizador que criou este torneio pode cancelá-lo.');
          return;
        }

        let confirmed = false;
        try {
          const typed = prompt(
            'Deseja realmente cancelar e excluir o torneio "' + targetTourn.name + '"?\\n\\nEsta ação é definitiva e o torneio será apagado.\\n\\nPara confirmar, digite EXCLUIR abaixo:'
          );
          if (typed && (cleanStr(typed) === 'excluir' || cleanStr(typed) === 'sim' || cleanStr(typed) === 'ok')) {
            confirmed = true;
          } else if (typed === null) {
            return;
          }
        } catch {}

        if (!confirmed) {
          confirmed = confirm('Deseja realmente cancelar e excluir o torneio "' + targetTourn.name + '" definitivamente? Clique em OK para confirmar.');
        }

        if (!confirmed) return;

        // Registra ID na lista persistente de excluídos (evita ressurgir do cache local)
        addDeletedTournId(tournId);

        // Remove fotos vinculadas exclusivamente a este torneio no Cloudflare R2
        await deleteTournamentR2Media(targetTourn);

        // Remove diretamente o nó individual no Firebase Realtime Database (respeitando as Rules $tournamentId)
        if (typeof database !== 'undefined' && database && typeof remove === 'function' && typeof ref === 'function') {
          try {
            await remove(ref(database, TOURN_CLOUD_PRIMARY + '/' + tournId));
          } catch (delErr) {
            console.warn('Falha ao remover torneio no Firebase:', delErr);
          }
        }

        // Remove do array em memória e salva apenas localmente (sem sobrescrever o nó pai na nuvem)
        tournaments = tournaments.filter(t => t.id !== tournId);
        saveStoredTournaments(tournaments, { skipCloud: true });

        if (selectedTournId === tournId) {
          selectedTournId = null;
          try {
            if (typeof sessionStorage !== 'undefined') {
              sessionStorage.removeItem('mare-certa-selected-tourn-id');
            }
          } catch {}
        }

        alert('✓ O torneio "' + targetTourn.name + '" foi cancelado e excluído com sucesso.');
        renderCurrentView();
      });
    });

    // Ações do Painel do Organizador: Autorizar entrada
    const approveReqBtns = document.querySelectorAll('[data-action="approve-join"]');
    approveReqBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const targetUid = btn.dataset.uid;
        const t = tournaments.find(x => x.id === tournId);
        if (!t) return;
        if (!t.participants) t.participants = {};
        const req = (t.pendingRequests || []).find(r => r.uid === targetUid);
        t.participants[targetUid] = {
          uid: targetUid,
          name: req?.userName || 'Pescador',
          joinedAt: Date.now()
        };
        t.pendingRequests = (t.pendingRequests || []).filter(r => r.uid !== targetUid);
        t.participantsCount = Object.keys(t.participants).length;
        saveStoredTournaments(tournaments, { targetTournamentId: t.id });
        alert('✓ Pescador ' + (req?.userName || '') + ' autorizado com sucesso no torneio!');
        renderCurrentView();
      });
    });

    // Ações do Painel do Organizador: Recusar solicitação
    const rejectReqBtns = document.querySelectorAll('[data-action="reject-join"]');
    rejectReqBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const targetUid = btn.dataset.uid;
        const t = tournaments.find(x => x.id === tournId);
        if (!t) return;
        t.pendingRequests = (t.pendingRequests || []).filter(r => r.uid !== targetUid);
        saveStoredTournaments(tournaments, { targetTournamentId: t.id });
        renderCurrentView();
      });
    });

    // Ações do Painel do Organizador: Homologar captura / foto na régua
    const approveCatchBtns = document.querySelectorAll('[data-action="approve-catch"]');
    approveCatchBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const catchId = btn.dataset.catchId;
        const t = tournaments.find(x => x.id === tournId);
        if (!t) return;
        const itemIndex = (t.pendingCatches || []).findIndex(c => c.id === catchId);
        if (itemIndex >= 0) {
          const approvedCatch = t.pendingCatches[itemIndex];
          t.pendingCatches.splice(itemIndex, 1);
          if (!Array.isArray(t.leaderboard)) t.leaderboard = [];
          const newEntry = {
            id: approvedCatch.id || catchId,
            fisherUid: approvedCatch.uid,
            fisherName: approvedCatch.fisherName,
            isPro: true,
            score: approvedCatch.score,
            species: approvedCatch.species,
            photoUrl: approvedCatch.photoUrl,
            capturedAt: new Date(approvedCatch.caughtAt || Date.now()).toISOString()
          };
          t.leaderboard.push(newEntry);
          t.leaderboard.sort((a, b) => b.score - a.score);
          t.catchesCount = (t.catchesCount || 0) + 1;
          saveStoredTournaments(tournaments, { targetTournamentId: t.id });

          // Se a foto aprovada ainda estiver em base64, sobe para o Cloudflare R2 em background
          if (approvedCatch.photoUrl && approvedCatch.photoUrl.startsWith('data:')) {
            uploadCommunityImage(approvedCatch.photoUrl, 'tournament', newEntry.id, approvedCatch.uid)
              .then(r2Url => {
                if (r2Url) {
                  const refreshed = tournaments.find(x => x.id === tournId);
                  if (refreshed) {
                    const lbItem = (refreshed.leaderboard || []).find(e => e.id === newEntry.id);
                    if (lbItem) lbItem.photoUrl = r2Url;
                    saveStoredTournaments(tournaments, { targetTournamentId: refreshed.id });
                    renderCurrentView();
                  }
                }
              }).catch(() => {});
          }

          alert('🏆 Troféu homologado e adicionado ao Pódio oficial do torneio com sucesso!');
          renderCurrentView();
        }
      });
    });

    // Ações do Painel do Organizador: Recusar captura
    const rejectCatchBtns = document.querySelectorAll('[data-action="reject-catch"]');
    rejectCatchBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const catchId = btn.dataset.catchId;
        const t = tournaments.find(x => x.id === tournId);
        if (!t) return;
        t.pendingCatches = (t.pendingCatches || []).filter(c => c.id !== catchId);
        saveStoredTournaments(tournaments, { targetTournamentId: t.id });
        alert('✕ Foto recusada por inconformidade com as regras.');
        renderCurrentView();
      });
    });

    // Excluir envio de captura do torneio (caso envie a foto errada ou medida errada)
    const deleteCatchBtns = document.querySelectorAll('[data-action="delete-tournament-catch"]');
    deleteCatchBtns.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const tournId = btn.dataset.id;
        const catchId = btn.dataset.catchId;
        const status = btn.dataset.status;
        const targetUid = btn.dataset.catchUid || '';
        const targetScore = btn.dataset.catchScore || '';
        const targetSpecies = btn.dataset.catchSpecies || '';
        const targetPhoto = btn.dataset.catchPhoto || '';
        const t = tournaments.find(x => x.id === tournId);
        if (!t) return;

        if (!confirm('Deseja realmente excluir este envio de peixe do torneio?\\n\\nEsta foto e sua pontuação serão removidas da disputa.')) {
          return;
        }

        const matchesCatch = (c) => {
          if (!c) return false;
          if (catchId && c.id && c.id === catchId) return true;
          if (catchId && ('catch-appr-' + (c.fisherUid || '') + '-' + (c.score || '')) === catchId) return true;
          if (catchId && ('catch-pend-' + (c.uid || '') + '-' + (c.score || '')) === catchId) return true;
          const scoreMatches = targetScore && String(c.score) === String(targetScore);
          const speciesMatches = targetSpecies && c.species === targetSpecies;
          const uidMatches = targetUid && (c.fisherUid === targetUid || c.uid === targetUid);
          if (scoreMatches && speciesMatches && (uidMatches || !targetUid)) return true;
          if (targetPhoto && c.photoUrl && c.photoUrl === targetPhoto) return true;
          return false;
        };

        let removed = false;
        let removedCatchPhoto = targetPhoto;

        if (Array.isArray(t.leaderboard)) {
          const prevLen = t.leaderboard.length;
          const found = t.leaderboard.find(matchesCatch);
          if (found && found.photoUrl) removedCatchPhoto = found.photoUrl;
          t.leaderboard = t.leaderboard.filter(c => !matchesCatch(c));
          if (t.leaderboard.length < prevLen) {
            removed = true;
            t.catchesCount = Math.max(0, (t.catchesCount || 1) - 1);
          }
        }
        if (Array.isArray(t.pendingCatches)) {
          const prevPending = t.pendingCatches.length;
          const foundPend = t.pendingCatches.find(matchesCatch);
          if (foundPend && foundPend.photoUrl) removedCatchPhoto = foundPend.photoUrl;
          t.pendingCatches = t.pendingCatches.filter(c => !matchesCatch(c));
          if (t.pendingCatches.length < prevPending) {
            removed = true;
          }
        }

        // Se ainda não encontrou pelo predicado, tenta remover pela medida correspondente
        if (!removed && Array.isArray(t.leaderboard) && t.leaderboard.length > 0) {
          const idx = t.leaderboard.findIndex(c => String(c.score) === String(targetScore));
          if (idx >= 0) {
            if (t.leaderboard[idx]?.photoUrl) removedCatchPhoto = t.leaderboard[idx].photoUrl;
            t.leaderboard.splice(idx, 1);
            removed = true;
            t.catchesCount = Math.max(0, (t.catchesCount || 1) - 1);
          }
        }

        // Remove também da fila offline caso estivesse pendente
        removeTournPhotoUpload(catchId);

        // Deleta o arquivo físico do Cloudflare R2 se estiver hospedado no bucket
        if (removedCatchPhoto && (removedCatchPhoto.includes('r2.dev') || removedCatchPhoto.includes('r2.cloudflarestorage') || removedCatchPhoto.includes('/tournament/'))) {
          try {
            let r2Key = '';
            const uIdx = removedCatchPhoto.indexOf('users/');
            if (uIdx >= 0) {
              const sub = removedCatchPhoto.slice(uIdx);
              r2Key = sub.split('?')[0].split('#')[0];
            } else {
              try {
                const u = new URL(removedCatchPhoto);
                r2Key = u.pathname.startsWith('/') ? u.pathname.slice(1) : u.pathname;
              } catch {}
            }
            if (r2Key) {
              deleteObjectsFromS3([r2Key]).catch(() => {});
            }
          } catch {}
        }

        saveStoredTournaments(tournaments, { targetTournamentId: t.id });
        renderCurrentView();
        alert('✓ Envio excluído com sucesso da disputa.');
      });
    });

    // Clique em qualquer pescador (pódio, tabela ou lista) abre o Modal de Perfil do Pescador
    const profileTriggers = document.querySelectorAll('.fisher-profile-trigger');
    profileTriggers.forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const uid = el.dataset.fisherProfileUid;
        const name = el.dataset.fisherName;
        if (!uid && !name) return;
        const effectiveUid = uid || ('mock-uid-' + encodeURIComponent(name || 'pescador'));
        const profs = (typeof profiles !== 'undefined' && profiles) ? profiles : {};
        if (!profs[effectiveUid]) {
          profs[effectiveUid] = {
            displayName: name || 'Pescador',
            email: '',
            createdAt: Date.now()
          };
        }
        const allCaps = (typeof captures !== 'undefined' && captures) ? captures : {};
        const curUid = (typeof auth !== 'undefined' && auth?.currentUser?.uid) ? auth.currentUser.uid : null;
        try {
          openFisherProfileModal(effectiveUid, profs, allCaps, curUid);
        } catch (err) {
          console.warn('Erro ao abrir perfil do pescador:', err);
        }
      });
    });

    // Voltar para a lista
    const backBtn = $('btnBackToTournaments');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        selectedTournId = null;
        try {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem('mare-certa-selected-tourn-id');
          }
        } catch {}
        renderCurrentView();
      });
    }

    // Botões PRO bloqueados
    const proLockedElements = document.querySelectorAll('[data-pro-action]');
    proLockedElements.forEach(el => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const reason = el.dataset.proAction || 'torneios';
        openProPaywallModal(reason);
      });
    });

    // Botão de submeter peixe
    const submitTrophyBtn = $('btnOpenSubmitCatchModal');
    if (submitTrophyBtn) {
      submitTrophyBtn.addEventListener('click', () => {
        if (!checkProStatus()) {
          openProPaywallModal('torneios');
          return;
        }
        const m = $('modalSubmitCatch');
        if (m) {
          m.hidden = false;
          m.classList.remove('is-closed');
          m.classList.add('is-open');
        }
        if (!window.__pendingTournamentAuditPhoto) {
          const wrap = $('auditPreviewWrap');
          if (wrap) wrap.style.display = 'none';
          const prompt = $('auditUploadPrompt');
          if (prompt) prompt.style.display = 'flex';
          const prev = $('imgAuditPreview');
          if (prev) prev.src = '';
        }
      });
    }

    // Botões de criar torneio
    const createBtns = document.querySelectorAll('#btnOpenCreateTournament, #btnHeaderOpenCreateModal, #btnEmptyCreateTourn');
    createBtns.forEach(b => {
      b.addEventListener('click', () => {
        if (!checkProStatus()) {
          openProPaywallModal('criar_torneio');
          return;
        }
        const m = $('modalCreateTournament');
        if (m) {
          m.hidden = false;
          m.classList.remove('is-closed');
          m.classList.add('is-open');
        }
      });
    });
  };

  // Submissão do formulário de criação de torneio
  const formCreate = $('formCreateTournament');
  if (formCreate) {
    formCreate.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!checkProStatus()) {
        openProPaywallModal('criar_torneio');
        return;
      }
      const name = $('inputTournName')?.value?.trim();
      const location = $('inputTournLocation')?.value?.trim() || 'Cabedelo · PB';
      const whatsappLink = $('inputTournWhatsapp')?.value?.trim();
      const scoringType = $('selectScoringType')?.value || 'length';
      const targetSpecies = $('inputTargetSpecies')?.value?.trim() || 'Todas as espécies';
      const startDate = $('inputStartDate')?.value || $('inputTournStart')?.value || new Date().toISOString().slice(0, 10);
      const endDate = $('inputEndDate')?.value || $('inputTournEnd')?.value || new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10);

      if (!name) return alert('Por favor, informe o nome do torneio.');
      if (!whatsappLink || !whatsappLink.includes('whatsapp.com')) {
        return alert('Informe um link válido de grupo do WhatsApp (ex: https://chat.whatsapp.com/...).');
      }

      const accessMode = document.querySelector('input[name="accessMode"]:checked')?.value || 'closed';
      const requiresApproval = accessMode === 'closed';

      const user = auth.currentUser;
      const myUid = user?.uid || ('creator-' + Date.now().toString(36));
      const creatorName = user?.displayName || (user?.email ? user.email.split('@')[0] : 'Pescador PRO');
      const nowMs = Date.now();
      const newTourn = {
        id: 'tourn-' + nowMs.toString(36),
        name,
        location,
        whatsappLink,
        scoringType,
        targetSpecies,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        coverPhotoUrl: './assets/torneio-banner.jpg',
        accessMode,
        requiresApproval,
        creatorUid: myUid,
        creatorName,
        createdAt: nowMs,
        participantsCount: 1,
        participants: {
          [myUid]: {
            uid: myUid,
            name: creatorName,
            joinedAt: nowMs
          }
        },
        pendingRequests: [],
        pendingCatches: [],
        catchesCount: 0,
        status: 'active',
        leaderboard: []
      };

      tournaments.unshift(newTourn);
      saveStoredTournaments(tournaments, { targetTournamentId: newTourn.id });

      // Fecha o modal
      const m = $('modalCreateTournament');
      if (m) {
        m.hidden = true;
        m.classList.add('is-closed');
        m.classList.remove('is-open');
      }
      formCreate.reset();
      document.querySelectorAll('.access-mode-card').forEach(c => {
        const inp = c.querySelector('input[type="radio"]');
        c.classList.toggle('is-selected', Boolean(inp && inp.checked));
      });

      // Abre diretamente o torneio recém-criado
      selectedTournId = newTourn.id;
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem('mare-certa-selected-tourn-id', selectedTournId);
          sessionStorage.setItem('mare-certa-active-tab', 'tournaments');
        }
      } catch {}
      renderCurrentView();
      alert('🏆 Torneio criado com sucesso! O ranking e pódio já estão ativos.');
    });
  }

  // Submissão do envio de troféu para o torneio com Upload R2 e Persistência Offline
  const formSubmitCatch = $('formSubmitTournamentCatch');
  if (formSubmitCatch) {
    formSubmitCatch.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!selectedTournId) return;
      const currentTourn = tournaments.find(t => t.id === selectedTournId);
      if (!currentTourn) return;

      const species = $('inputCatchSpecies')?.value?.trim() || 'Peixe Troféu';
      const score = parseFloat($('inputCatchMeasure')?.value) || 0;
      const bait = $('inputCatchBait')?.value?.trim() || '';
      const rawPhoto = window.__pendingTournamentAuditPhoto || '';
      if (!rawPhoto) {
        alert('Por favor, selecione e enquadre a foto do peixe na régua ou balança para validação da auditoria.');
        return;
      }
      const catchId = 'catch-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);

      const user = auth.currentUser;
      const fisherUid = user?.uid || 'local-pro-user';
      const fisherName = user?.displayName || (user?.email ? user.email.split('@')[0] : 'Pescador Competidor');
      const isOrganizerSubmitting = Boolean(
        (currentTourn.creatorUid && currentTourn.creatorUid === fisherUid) ||
        (!currentTourn.creatorUid && currentTourn.creatorName === fisherName)
      );

      // 1. Persistência Offline Imediata da Foto (IndexedDB / LocalStorage)
      if (rawPhoto && rawPhoto.startsWith('data:')) {
        try {
          saveLocalS3Photo(catchId, {
            id: catchId,
            dataUrl: rawPhoto,
            uid: fisherUid,
            tournId: currentTourn.id,
            createdAt: Date.now()
          });
        } catch {}
      }

      // Foto inicial para exibição instantânea sem quebra
      const initialPhotoUrl = rawPhoto || './assets/peixe-teste.jpg';

      if (isOrganizerSubmitting) {
        const newCatchEntry = {
          id: catchId,
          fisherUid,
          fisherName,
          isPro: true,
          species,
          score,
          photoUrl: initialPhotoUrl,
          capturedAt: new Date().toISOString(),
          bait
        };

        if (!currentTourn.leaderboard) currentTourn.leaderboard = [];
        currentTourn.leaderboard.push(newCatchEntry);

        currentTourn.leaderboard.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime();
        });

        currentTourn.catchesCount = (currentTourn.catchesCount || 0) + 1;
        currentTourn.participantsCount = Math.max(currentTourn.participantsCount || 0, currentTourn.leaderboard.length);
      } else {
        if (!Array.isArray(currentTourn.pendingCatches)) currentTourn.pendingCatches = [];
        const unitSuffix = currentTourn.scoringType === 'weight' ? ' kg' : (currentTourn.scoringType === 'length' ? ' cm' : ' un.');
        currentTourn.pendingCatches.push({
          id: catchId,
          uid: fisherUid,
          fisherName,
          species,
          score,
          scoreFormatted: String(score) + unitSuffix,
          photoUrl: initialPhotoUrl,
          caughtAt: new Date().toISOString(),
          bait
        });
      }
      saveStoredTournaments(tournaments, { targetTournamentId: currentTourn.id });

      // 2. Upload Assíncrono para o Cloudflare R2 com separação em pasta por usuário (users/{uid}/tournament/)
      if (rawPhoto && rawPhoto.startsWith('data:')) {
        queueTournPhotoUpload({
          catchId,
          dataUrl: rawPhoto,
          tournId: currentTourn.id,
          uid: fisherUid
        });

        uploadCommunityImage(rawPhoto, 'tournament', catchId, fisherUid)
          .then((s3Url) => {
            if (s3Url) {
              removeTournPhotoUpload(catchId);
              const t = tournaments.find(x => x.id === currentTourn.id);
              if (t) {
                const lb = (t.leaderboard || []).find(e => e.id === catchId || (e.fisherUid === fisherUid && String(e.score) === String(score)));
                if (lb) lb.photoUrl = s3Url;
                const pc = (t.pendingCatches || []).find(e => e.id === catchId);
                if (pc) pc.photoUrl = s3Url;
                saveStoredTournaments(tournaments, { targetTournamentId: t.id });
                renderCurrentView();
                console.log('✓ Foto do torneio enviada ao Cloudflare R2:', s3Url);
              }
            }
          })
          .catch((err) => {
            console.warn('Foto enfileirada para sincronização offline:', err);
          });
      }

      // Carimba automaticamente a telemetria ambiental e salva no Diário Secreto (alimenta as métricas de 6 meses)
      try {
        const stamped = stampCatchTelemetry({
          uid: fisherUid,
          species,
          weight: currentTourn.scoringType === 'weight' ? score : 0,
          length: currentTourn.scoringType === 'length' ? score : 0,
          bait,
          photoUrl: initialPhotoUrl,
          spot: { name: currentTourn.location || 'Pesqueiro do Torneio', region: 'Torneio', isSecret: true },
          userNotes: '🏆 Troféu registrado no torneio: ' + currentTourn.name
        });
        stamped.isTournamentEntry = true;
        stamped.tournamentId = currentTourn.id;
        stamped.tournamentName = currentTourn.name;
        try {
          const diaryStore = new DiaryStorage();
          diaryStore.saveCatch(stamped).catch(() => {});
        } catch {}
      } catch (diaryErr) {
        console.warn('Registro no Diário Secreto:', diaryErr);
      }

      // Fecha modal de envio e limpa preview
      window.__pendingTournamentAuditPhoto = '';
      window.__rawTournamentAuditFile = null;
      const inpAudit = $('inputAuditPhoto');
      if (inpAudit) inpAudit.value = '';
      const wrap = $('auditPreviewWrap');
      if (wrap) wrap.style.display = 'none';
      const prompt = $('auditUploadPrompt');
      if (prompt) prompt.style.display = 'flex';
      const prev = $('imgAuditPreview');
      if (prev) prev.src = '';

      const m = $('modalSubmitCatch');
      if (m) {
        m.hidden = true;
        m.classList.add('is-closed');
        m.classList.remove('is-open');
      }
      formSubmitCatch.reset();

      renderCurrentView();
      if (isOrganizerSubmitting) {
        alert('🎉 Troféu homologado no torneio! O ranking e pódio foram atualizados.');
      } else {
        alert('📸 Foto enviada para a Auditoria do Organizador! Assim que ele aprovar na régua/balança, sua marca entra no Pódio oficial.');
      }
    });
  }

  // Sincronização em tempo real na nuvem (Firebase RTDB) para que todas as contas e navegadores vejam os mesmos torneios
  let initialCloudSyncDone = false;
  const subscribeCloudTournaments = () => {
    if (typeof database === 'undefined' || !database || typeof onValue !== 'function' || typeof ref !== 'function') return;
    try {
      onValue(ref(database, TOURN_CLOUD_PRIMARY), (snap) => {
        const val = snap.val();
        const rawRemoteList = val && typeof val === 'object' ? normalizeCloudMapToList(val) : [];
        const { visible: remoteList, expired: expiredRemote } = filterVisibleTournaments(rawRemoteList);
        if (expiredRemote.length > 0) {
          purgeExpiredTournaments(expiredRemote);
        }
        const remoteIds = new Set(remoteList.map(t => t.id));
        const curUid = (typeof auth !== 'undefined' && auth?.currentUser?.uid) || null;

        // Na primeira carga, se este usuário criou algum torneio localmente (offline/antes da correção) que ainda não subiu para o Firebase, sobe apenas os dele individualmente
        if (!initialCloudSyncDone && curUid) {
          initialCloudSyncDone = true;
          const localOnlyMine = getStoredTournaments().filter(t => t && t.creatorUid === curUid && !remoteIds.has(t.id));
          if (localOnlyMine.length > 0) {
            localOnlyMine.forEach(t => syncSingleTournamentToCloud(t));
            const merged = [...localOnlyMine, ...remoteList].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            tournaments = merged;
            saveStoredTournaments(merged, { skipCloud: true, skipBroadcast: true });
            renderCurrentView();
            return;
          }
        }

        // A nuvem (Firebase) é a fonte da verdade: torneios deletados no Firebase somem imediatamente de todas as contas/máquinas
        tournaments = remoteList;
        saveStoredTournaments(remoteList, { skipCloud: true, skipBroadcast: true });
        renderCurrentView();
      }, (err) => {
        console.warn('Leitura de torneios no Firebase (' + TOURN_CLOUD_PRIMARY + '):', err);
      });
    } catch (e) {
      console.warn('Erro ao assinar torneios no Firebase:', e);
    }
  };
  subscribeCloudTournaments();

  if (tournBroadcast) {
    tournBroadcast.onmessage = (ev) => {
      if (ev?.data?.type === 'tournaments-updated' && Array.isArray(ev.data.list)) {
        tournaments = ev.data.list.map(normalizeTournamentItem).filter(Boolean);
        renderCurrentView();
      }
    };
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (ev) => {
      if (ev.key === TOURN_STORE_KEY) {
        tournaments = getStoredTournaments();
        renderCurrentView();
      }
    });
  }

  // Ouvinte de mudança de conta/status PRO (ex: usuário fez login PRO)
  if (typeof auth !== 'undefined' && auth.onAuthStateChanged) {
    auth.onAuthStateChanged((user) => {
      if (user && tournaments.length > 0) {
        syncCloudTournaments(tournaments);
      }
      renderCurrentView();
    });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('mare-certa:pro-changed', () => {
      renderCurrentView();
    });
  }

  // Ouvinte de clique na aba Torneios para re-renderizar garantindo estado fresco
  const tournTab = $('tournamentsTab');
  if (tournTab) {
    tournTab.addEventListener('click', () => {
      renderCurrentView();
    });
  }

  // Se recarregou com F5 e havia um torneio selecionado, garante que a aba Torneios seja exibida
  if (selectedTournId && typeof document !== 'undefined') {
    const tTab = $('tournamentsTab');
    const tPanel = $('tournamentsPanel');
    if (tTab && tPanel) {
      document.querySelectorAll('[role="tab"]').forEach(tb => tb.setAttribute('aria-selected', 'false'));
      document.querySelectorAll('[role="tabpanel"]').forEach(tp => { tp.hidden = true; });
      tTab.setAttribute('aria-selected', 'true');
      tTab.tabIndex = 0;
      tPanel.hidden = false;
    }
  }

  // Inicialização inicial
  renderCurrentView();
};

if (typeof document !== 'undefined') {
  initTournamentsController();
}
`;

const baseOptions = { bundle: true, format: 'esm', minify: true, logLevel: 'silent' };
await Promise.all([
  build({ ...baseOptions, entryPoints: ['src/preview-b/enhancements.js'], outfile: 'dist/preview-b.js' }),
  build({ ...baseOptions, entryPoints: ['src/preview-b/window-marine-view.js'], outfile: 'dist/marine-b.js' }),
  build({ ...baseOptions, entryPoints: ['src/preview-b/admin.js'], outfile: 'dist/admin.js' }),
  build({ ...baseOptions, stdin: { contents: ranking, resolveDir: resolve('src'), sourcefile: 'ranking-b.js' }, outfile: 'dist/ranking-b.js' })
]);
copyFileSync('dist/styles.css', 'dist/admin/styles.css');
copyFileSync('dist/versao-b.css', 'dist/admin/versao-b.css');
copyFileSync('dist/admin.js', 'dist/admin/admin.js');
html = html.replace(
  '<h1 class="tournaments-main-title">Torneios Privados entre Amigos</h1>',
  '<h2 class="tournaments-main-title panel-hero-heading">Torneios Privados entre Amigos</h2>'
);

for (const [file, before] of originals) if (hash(file) !== before) throw new Error(`A versão A foi alterada: ${file}`);
writeFileSync('dist/index.html', html);
await import('./prepare-pages.mjs');

// Geração Estática Pré-Renderizada (SSG) das 82+ Páginas de Tábua da Maré por Cidade (dist/tabua-da-mare/[slug]/index.html)
const baseDistHtml = readFileSync('dist/index.html', 'utf8');
const escAttr = val => String(val ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
for (const loc of SEO_COASTAL_LOCATIONS) {
  const cityTide = generateAstronomicalTideDay(buildTodayIso, loc.latitude, loc.longitude);
  const citySeo = buildAdaptiveSeoMetadata({
    location: loc,
    events: cityTide?.events || [],
    dateString: buildTodayIso,
    baseUrl: 'https://horadamare.com.br/',
    useCleanPath: true
  });

  let cityHtml = baseDistHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escAttr(citySeo.title)}</title>`)
    .replace(/(<meta id="dynamicSeoDescription" name="description" content=")[^"]*(")/, `$1${escAttr(citySeo.description)}$2`)
    .replace(/(<meta id="dynamicSeoKeywords" name="keywords" content=")[^"]*(")/, `$1${escAttr(citySeo.keywords)}$2`)
    .replace(/(<link id="dynamicCanonicalLink" rel="canonical" href=")[^"]*(")/, `$1${escAttr(citySeo.cleanCanonicalUrl)}$2`)
    .replace(/(<meta id="ogTitle" property="og:title" content=")[^"]*(")/, `$1${escAttr(citySeo.ogTitle)}$2`)
    .replace(/(<meta id="ogDescription" property="og:description" content=")[^"]*(")/, `$1${escAttr(citySeo.ogDescription)}$2`)
    .replace(/(<meta id="ogUrl" property="og:url" content=")[^"]*(")/, `$1${escAttr(citySeo.cleanCanonicalUrl)}$2`)
    .replace(/(<meta id="ogImageAlt" property="og:image:alt" content=")[^"]*(")/, `$1${escAttr(citySeo.ogImageAlt)}$2`)
    .replace(/(<meta id="twitterTitle" name="twitter:title" content=")[^"]*(")/, `$1${escAttr(citySeo.twitterTitle)}$2`)
    .replace(/(<meta id="twitterDescription" name="twitter:description" content=")[^"]*(")/, `$1${escAttr(citySeo.twitterDescription)}$2`)
    .replace(/(<meta id="geoRegion" name="geo\.region" content=")[^"]*(")/, `$1${escAttr(citySeo.geoRegion)}$2`)
    .replace(/(<meta id="geoPlacename" name="geo\.placename" content=")[^"]*(")/, `$1${escAttr(citySeo.geoPlacename)}$2`)
    .replace(/(<meta id="geoPosition" name="geo\.position" content=")[^"]*(")/, `$1${escAttr(citySeo.geoPosition)}$2`)
    .replace(/(<meta id="geoIcbm" name="ICBM" content=")[^"]*(")/, `$1${escAttr(citySeo.geoIcbm)}$2`)
    .replace(
      /<script id="dynamicJsonLd" type="application\/ld\+json">[\s\S]*?<\/script>/,
      `<script id="dynamicJsonLd" type="application/ld+json">${JSON.stringify(citySeo.jsonLd)}</script>\n    <script id="initialSeoLocationScript">window.__INITIAL_SEO_LOCATION__ = ${JSON.stringify(loc)};</script>`
    )
    .replace(/<span id="heroSeoH1" class="hero-seo-kicker">[\s\S]*?<\/span>/, `<span id="heroSeoH1" class="hero-seo-kicker">${escAttr(citySeo.heading)}</span>`)
    .replace(/<strong id="locationName">[\s\S]*?<\/strong>/, `<strong id="locationName">${escAttr(`${loc.name}, ${loc.admin1}`)}</strong>`)
    .replace(/<h2 id="seoDynamicLocationTitle">[\s\S]*?<\/h2>/, `<h2 id="seoDynamicLocationTitle">${escAttr(citySeo.heading)}</h2>`)
    .replace(/<p id="seoDynamicLocationText" class="seo-coastal-summary">[\s\S]*?<\/p>/, `<p id="seoDynamicLocationText" class="seo-coastal-summary">${escAttr(citySeo.summaryParagraph)}</p>`)
    .replace(
      /<!-- SEO_DYNAMIC_CITY_CONTENT_START -->[\s\S]*?<!-- SEO_DYNAMIC_CITY_CONTENT_END -->/,
      `<!-- SEO_DYNAMIC_CITY_CONTENT_START --><div id="seoDynamicCityContent">${renderSeoCityDynamicBlocksHtml(citySeo)}</div><!-- SEO_DYNAMIC_CITY_CONTENT_END -->`
    )
    .replace(
      /<div id="seoSiloDirectoryWrap" class="seo-spots-block">[\s\S]*?<\/div>\s*<\/section>/,
      `<div id="seoSiloDirectoryWrap" class="seo-spots-block">\n          <h3 class="seo-spots-subtitle">Tábua da Maré nas Principais Praias, Portos e Capitais Costeiras do Brasil (${SEO_COASTAL_LOCATIONS.length} Localidades)</h3>\n          ${renderSeoNationalSiloDirectoryHtml(loc.slug)}\n        </div>\n      </section>`
    )
    .replace(/(href|src)="\.\/(?!\/)/g, '$1="../../');

  const cityDir = resolve('dist', 'tabua-da-mare', loc.slug);
  mkdirSync(cityDir, { recursive: true });
  writeFileSync(resolve(cityDir, 'index.html'), cityHtml);
}

// Sincronizar backend PHP em dist/api para deploy contínuo na Hostinger
const apiDir = resolve('dist', 'api');
mkdirSync(apiDir, { recursive: true });
const backendDir = resolve('backend-hostinger');
const phpFiles = readdirSync(backendDir).filter(f => f.endsWith('.php'));
for (const file of phpFiles) {
  copyFileSync(resolve(backendDir, file), resolve(apiDir, file));
}
const apiDataDir = resolve(apiDir, 'data');
mkdirSync(apiDataDir, { recursive: true });
if (existsSync(resolve(backendDir, 'data', 'approved_subscriptions.json'))) {
  copyFileSync(resolve(backendDir, 'data', 'approved_subscriptions.json'), resolve(apiDataDir, 'approved_subscriptions.json'));
}

console.log(`Versão B definida como principal: http://localhost:4173/ (+ ${SEO_COASTAL_LOCATIONS.length} páginas SSG geradas em dist/tabua-da-mare/)`);
console.log('Versão A arquivada em http://localhost:4173/versao-a.html');
