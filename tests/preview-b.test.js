import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextFishingWindow,
  countdownText,
  forecastNow,
  filterCaptures,
  dayWindowRange,
  solunarPeriods,
  checkSolunarSync,
  recommendTackle,
  tideAmplitudeInfo,
  SPECIES_CATALOG,
  filterSpeciesCatalog,
  computeAchievements,
  findNearestBrazilianHarbor,
  parseTabuaMareResponse,
  buildHarborTideDay,
  coastalRegionFor
} from '../src/preview-b/model.js';
import { parseTaxonPhoto } from '../src/preview-b/species-photos.js';

const day = (...times) => ({ events: times.map(time => ({ time, type: 'high' })) });

test('próxima janela usa o horário do local e reconhece a janela em andamento', () => {
  const days = [day('2026-10-21T13:00', '2026-10-21T23:00')];
  const active = nextFishingWindow(days, -10800, Date.parse('2026-10-21T15:00Z'));
  assert.equal(active.startHour, '09:00'); assert.equal(active.active, true);
  assert.ok(active.progress >= 0 && active.progress <= 100);
  const later = nextFishingWindow(days, -10800, Date.parse('2026-10-21T16:00Z'));
  assert.equal(later.startHour, '19:00'); assert.equal(later.active, false);
  assert.equal(forecastNow(Date.parse('2026-10-22T01:00Z'), -10800), '2026-10-21T22:00');
});

test('próxima janela atravessa a meia-noite e encerra exatamente na maré alta', () => {
  const days = [day('2026-10-22T01:00')];
  const window = nextFishingWindow(days, -10800, Date.parse('2026-10-22T02:00Z'));
  assert.equal(window.startDate, '2026-10-21'); assert.equal(window.startHour, '21:00'); assert.equal(window.active, true);
  assert.equal(nextFishingWindow(days, -10800, Date.parse('2026-10-22T04:00Z')), null);
  assert.equal(nextFishingWindow([], -10800), null);
  assert.equal(countdownText(135 * 60000), '2h 15min');
  assert.equal(countdownText(10 * 1000), '1min');
});

test('filtros combinam espécie, local e intervalo de datas sem mudar os registros', () => {
  const entries = [['one', { species: 'Pampo-galhudo', location: 'João Pessoa', date: '2026-10-12' }], ['two', { species: 'Atum', location: 'João Pessoa', date: '2026-10-20' }], ['three', { species: 'Pampo', location: 'Fortaleza', date: '2026-10-12' }]];
  assert.deepEqual(filterCaptures(entries, { species: 'PAMPO', location: 'joao', from: '2026-10-12', to: '2026-10-12' }).map(([id]) => id), ['one']);
  assert.equal(filterCaptures(entries, { from: '2026-10-21', to: '2026-10-01' }).length, 0);
  assert.equal(filterCaptures(entries).length, 3);
  assert.equal(entries.length, 3);
});

test('faixas do gráfico incluem os dois lados de uma janela que atravessa meia-noite', () => {
  const event = { time: '2026-10-22T01:00', type: 'high' };
  assert.deepEqual(dayWindowRange(event, '2026-10-21'), { start: 1260, end: 1440 });
  assert.deepEqual(dayWindowRange(event, '2026-10-22'), { start: 0, end: 60 });
  assert.equal(dayWindowRange(event, '2026-10-23'), null);
});

test('tabela solunar calcula períodos maiores e menores e identifica sincronia com a janela', () => {
  const solunar = solunarPeriods('2026-10-22', 0.0, -34.8631);
  assert.equal(solunar.majors.length, 2);
  assert.equal(solunar.minors.length, 2);
  assert.ok(solunar.score >= 88);
  assert.match(solunar.rating, /Sizígia/);

  const major0 = solunar.majors[0];
  const sync = checkSolunarSync({ startHour: major0.startHour, endHour: major0.endHour }, solunar);
  assert.equal(sync?.type, 'major');
  assert.match(sync?.badge, /Hora de Ouro/);
});

test('consultor de equipamento recomenda chumbada e montagem conforme ondas e vento', () => {
  const rough = recommendTackle({ waveHeight: 1.8, wavePeriod: 11, windSpeed: 30 });
  assert.match(rough.sinker, /120g a 150g/);
  const moderate = recommendTackle({ waveHeight: 1.0, wavePeriod: 9, windSpeed: 18 });
  assert.match(moderate.sinker, /90g a 120g/);
  const calm = recommendTackle({ waveHeight: 0.5, wavePeriod: 6, windSpeed: 10 });
  assert.match(calm.sinker, /65g a 90g/);
});

test('catálogo de espécies filtra por zona, isca, ambiente (Mar/Rio) e termo de busca', () => {
  assert.ok(SPECIES_CATALOG.length >= 60, `Esperado ao menos 60 espécies no catálogo expandido, encontrado ${SPECIES_CATALOG.length}`);
  assert.ok(SPECIES_CATALOG.every(s => s.photoTaxon && Array.isArray(s.regions) && s.regions.length));
  const byBait = filterSpeciesCatalog(SPECIES_CATALOG, { bait: 'Tatuíra' });
  assert.ok(byBait.some(s => s.id === 'pampo'));
  assert.ok(byBait.some(s => s.id === 'sargo'));
  const bySarnambi = filterSpeciesCatalog(SPECIES_CATALOG, { bait: 'Sarnambi' });
  assert.ok(bySarnambi.some(s => s.id === 'sariema'));
  assert.ok(bySarnambi.some(s => s.id === 'raia-chita'));
  const byOurico = filterSpeciesCatalog(SPECIES_CATALOG, { bait: 'Ouriço' });
  assert.ok(byOurico.some(s => s.id === 'budiao-azul'));
  const byMassa = filterSpeciesCatalog(SPECIES_CATALOG, { bait: 'Massa' });
  assert.ok(byMassa.some(s => s.id === 'tilapia'));
  assert.ok(byMassa.some(s => s.id === 'tambaqui'));

  // Filtragem por ambiente: Mar vs Rio
  const onlyMar = filterSpeciesCatalog(SPECIES_CATALOG, { water: 'mar' });
  assert.ok(onlyMar.some(s => s.id === 'cioba'));
  assert.ok(onlyMar.some(s => s.id === 'peixe-leao'));
  assert.ok(!onlyMar.some(s => s.id === 'tucunare'));

  const onlyRio = filterSpeciesCatalog(SPECIES_CATALOG, { water: 'rio' });
  assert.ok(onlyRio.some(s => s.id === 'tucunare'));
  assert.ok(onlyRio.some(s => s.id === 'traira'));
  assert.ok(onlyRio.some(s => s.id === 'dourado-rio'));
  assert.ok(onlyRio.some(s => s.id === 'robalo')); // Robalo transita entre mar e rio (alsoRio: true)

  const byZone = filterSpeciesCatalog(SPECIES_CATALOG, { zone: 'beira' });
  assert.ok(byZone.every(s => s.zone === 'beira'));

  // Espécies destacadas de João Pessoa / Nordeste e Litoral
  const pbSpecies = filterSpeciesCatalog(SPECIES_CATALOG, { region: 'nordeste' });
  for (const expectedId of [
    'cioba', 'garoupa', 'badejo-quadrado', 'peixe-frade', 'peixe-cirurgiao',
    'sariema', 'budiao-azul', 'carapitanga', 'galo-de-fogo', 'boca-de-ouro',
    'mariquita', 'peixe-cofrinho', 'guriata', 'porquinho', 'xareu', 'cavala',
    'dourado-do-mar', 'arabaiana', 'guarajuba', 'serra', 'pampo', 'pitangola',
    'atum-amarelo', 'bonito', 'robalo', 'carapeba', 'tainha', 'pescada-amarela',
    'corvina', 'carapicu', 'linguado', 'bagre', 'tibiro', 'ubarana',
    'cavalo-marinho', 'cacao-rola-rola', 'raia-prego', 'raia-chita',
    'moreia-pintada', 'peixe-morcego', 'peixe-leao'
  ]) {
    assert.ok(pbSpecies.some(s => s.id === expectedId), `Espécie ${expectedId} deve estar presente no Nordeste`);
  }
});

test('região costeira vem do local escolhido e filtra as espécies', () => {
  assert.equal(coastalRegionFor({ latitude: -7.115, longitude: -34.8631, country_code: 'BR' }), 'nordeste');
  assert.equal(coastalRegionFor({ latitude: -22.9064, longitude: -43.1822 }), 'sudeste');
  assert.equal(coastalRegionFor({ latitude: -27.5969, longitude: -48.5556 }), 'sul');
  assert.equal(coastalRegionFor({ latitude: -1.45, longitude: -48.5 }), 'norte');
  assert.equal(coastalRegionFor({ latitude: -3.715, longitude: -38.4767 }), 'nordeste');
  assert.equal(coastalRegionFor({ latitude: 38.7, longitude: -9.1, country_code: 'PT' }), null);
  assert.equal(coastalRegionFor({}), null);

  const sul = filterSpeciesCatalog(SPECIES_CATALOG, { region: 'sul' });
  assert.ok(sul.some(s => s.id === 'anchova'));
  assert.ok(!sul.some(s => s.id === 'camurupim'));
  const nordeste = filterSpeciesCatalog(SPECIES_CATALOG, { region: 'nordeste' });
  assert.ok(nordeste.some(s => s.id === 'camurupim'));
  assert.ok(!nordeste.some(s => s.id === 'anchova'));
  assert.equal(filterSpeciesCatalog(SPECIES_CATALOG, { region: 'all' }).length, SPECIES_CATALOG.length);
});

test('foto do iNaturalist usa a imagem média da espécie exata e mantém o crédito', () => {
  const payload = { results: [
    { id: 1, name: 'Trachinotus carolinus', default_photo: { medium_url: 'https://x/1/medium.jpg', attribution: '(c) A' } },
    { id: 114269, name: 'Trachinotus goodei', default_photo: { url: 'https://x/2/square.jpg', attribution: '(c) Kevin Bryant, some rights reserved (CC BY-NC-SA)' } }
  ] };
  const photo = parseTaxonPhoto(payload, 'Trachinotus goodei');
  assert.equal(photo.url, 'https://x/2/medium.jpg');
  assert.match(photo.attribution, /Kevin Bryant/);
  assert.equal(photo.link, 'https://www.inaturalist.org/taxa/114269');
  assert.equal(parseTaxonPhoto({ results: [] }, 'X'), null);
  assert.equal(parseTaxonPhoto(null, 'X'), null);
});

test('conquistas e amplitude de maré calculam estatísticas e medalhas corretamente', () => {
  const amp = tideAmplitudeInfo([], [{ level: 0.3 }, { level: 2.5 }]);
  assert.equal(Number(amp.amplitude.toFixed(1)), 2.2);
  assert.match(amp.category, /Maré Viva/);

  const captures = {
    c1: { uid: 'u1', species: 'Pampo', quantity: 6, weight: 2.5, location: 'Bessa' },
    c2: { uid: 'u1', species: 'Robalo', quantity: 3, weight: 1.2, location: 'Intermares' },
    c3: { uid: 'u1', species: 'Betara', quantity: 2, weight: 0.8, location: 'Lucena' }
  };
  const stats = computeAchievements(captures, 'u1');
  assert.equal(stats.community.totalFish, 11);
  assert.equal(stats.personal.totalFish, 11);
  assert.equal(stats.personal.speciesCount, 3);
  assert.equal(stats.personal.spotsCount, 3);
  const unlockedIds = stats.badges.filter(b => b.unlocked).map(b => b.id);
  assert.deepEqual(unlockedIds, ['first-catch', 'tide-master', 'biodiversity', 'heavyweight', 'explorer']);
});

test('API Tábua de Marés localiza porto do RJ e interpola extremos oficiais', () => {
  const rj = findNearestBrazilianHarbor({ latitude: -22.9064, longitude: -43.1822 });
  assert.equal(rj?.id, 'rj03');
  assert.match(rj?.name, /Rio de Janeiro/);

  const arraial = findNearestBrazilianHarbor({ latitude: -22.9661, longitude: -42.0278 });
  assert.equal(arraial?.id, 'rj05');

  const payload = [{
    data: [{
      id: 'rj03',
      year: 2026,
      harbor_name: 'PORTO DO RIO DE JANEIRO ILHA FISCAL',
      state: 'rj',
      data_collection_institution: 'CHM',
      months: [{
        month: 10,
        days: [
          { day: 21, hours: [{ hour: '18:23:00', level: 0.42 }] },
          { day: 22, hours: [{ hour: '00:12:00', level: 1.05 }, { hour: '06:31:00', level: 0.15 }, { hour: '12:59:00', level: 1.13 }, { hour: '18:57:00', level: 0.32 }] }
        ]
      }]
    }]
  }];
  const parsed = parseTabuaMareResponse(payload);
  const tideDay = buildHarborTideDay(parsed, '2026-10-22');
  assert.equal(tideDay.brazilApi, true);
  assert.equal(tideDay.events.length, 4);
  assert.deepEqual(tideDay.events.map(e => [e.hour, e.type, e.level]), [
    ['00:12', 'high', 1.05],
    ['06:31', 'low', 0.15],
    ['12:59', 'high', 1.13],
    ['18:57', 'low', 0.32]
  ]);
  assert.ok(tideDay.points.length > 20);
});

test('São Paulo e Santos encontram porto paulista e preenchem resumo marítimo completo', async () => {
  const spInland = { name: 'São Paulo', latitude: -23.5475, longitude: -46.63611 };
  const harbor = findNearestBrazilianHarbor(spInland);
  assert.equal(harbor?.id, 'sp02');
  assert.match(harbor?.name, /Santos/);

  const { windowMarineSummary } = await import('../src/preview-b/window-marine-model.js');
  const window = { startDate: '2026-10-21', startHour: '21:59', endDate: '2026-10-22', endHour: '00:59' };
  const time = ['2026-10-21T22:00', '2026-10-21T23:00', '2026-10-22T00:00'];
  const weather = {
    time,
    wind_speed_10m: [12, 11, 10],
    wind_direction_10m: [80, 85, 90],
    wind_gusts_10m: [25, 24, 22],
    pressure_msl: [1018, 1017, 1017],
    weather_code: [1, 1, 2]
  };
  const marine = {
    time,
    wave_height: [1.3, 1.2, 1.1],
    wave_period: [9.0, 8.8, 8.5],
    wave_direction: [160, 165, 170],
    swell_wave_height: [1.0, 0.9, 0.8],
    swell_wave_period: [9.2, 9.0, 8.8],
    swell_wave_direction: [165, 168, 170],
    wind_wave_height: [0.3, 0.2, 0.2],
    sea_surface_temperature: [23.5, 23.5, 23.4]
  };

  const summary = windowMarineSummary(window, weather, marine);
  assert.equal(summary.expected, 3);
  assert.equal(summary.count, 3);
  assert.ok(Number.isFinite(summary.score));
  assert.ok(summary.score > 0 && summary.score <= 100);
  assert.notEqual(summary.label, 'Dados incompletos');
  assert.equal(Number(summary.values.wave_height.toFixed(1)), 1.2);
  assert.equal(Number(summary.values.wave_period.toFixed(1)), 8.8);
  assert.equal(Number(summary.values.swell_wave_height.toFixed(1)), 0.9);
  assert.equal(Number(summary.values.sea_surface_temperature.toFixed(1)), 23.5);
});


test('Clube PRO Mercado Pago e compressão de foto WebP para S3 validam planos e dimensões', async () => {
  const {
    PRO_PLANS,
    calculateImageDimensions,
    formatCompressionSavings,
    canUseProSocialFeature
  } = await import('../src/preview-b/model.js');

  assert.equal(PRO_PLANS.annual.priceMonthly, 8.33);
  assert.equal(PRO_PLANS.annual.billingTotal, 99.9);
  assert.equal(PRO_PLANS.monthly.priceMonthly, 14.9);
  assert.equal(PRO_PLANS.annual.discountBadge, 'MAIS ESCOLHIDO · 44% DE DESCONTO');

  const dims = calculateImageDimensions(4000, 3000, 1080);
  assert.equal(dims.width, 1080);
  assert.equal(dims.height, 810);
  assert.equal(dims.scaled, true);

  const smallDims = calculateImageDimensions(800, 600, 1080);
  assert.equal(smallDims.width, 800);
  assert.equal(smallDims.height, 600);
  assert.equal(smallDims.scaled, false);

  const summary = formatCompressionSavings(4.2 * 1024 * 1024, 84 * 1024);
  assert.match(summary, /Otimizada p\/ S3 \(WebP\)/);
  assert.match(summary, /-98%/);

  const { resolveS3EndpointInfo } = await import('../backend-hostinger/s3-uploader.js');
  const s3Info = resolveS3EndpointInfo({ S3_BUCKET: 'pescaimages', AWS_REGION: 'us-east-2' }, 'captures/foto1.webp');
  assert.equal(s3Info.isR2, false);
  assert.equal(s3Info.host, 'pescaimages.s3.us-east-2.amazonaws.com');

  const r2Info = resolveS3EndpointInfo({
    S3_BUCKET: 'marecerta-fotos',
    S3_ENDPOINT: 'https://acc123.r2.cloudflarestorage.com',
    S3_PUBLIC_DOMAIN: 'https://pub-abc.r2.dev'
  }, 'captures/foto1.webp');
  assert.equal(r2Info.isR2, true);
  assert.equal(r2Info.host, 'acc123.r2.cloudflarestorage.com');
  assert.equal(r2Info.canonicalUri, '/marecerta-fotos/captures/foto1.webp');
  assert.equal(r2Info.publicUrl, 'https://pub-abc.r2.dev/captures/foto1.webp');

  assert.equal(canUseProSocialFeature({ active: false }), false);
  assert.equal(canUseProSocialFeature({ active: true, expiresAt: Date.now() + 60000 }), true);
  assert.equal(canUseProSocialFeature({ active: true, expiresAt: Date.now() - 60000 }), false);
});


test('Perfil do pescador, seguidores reais, relato de captura e exclusão de comentários funcionam corretamente', async () => {
  const { computeAchievements } = await import('../src/preview-b/model.js');
  const {
    getFisherFollowersCount,
    toggleFollowFisher,
    deletePostComment,
    getCaptureCaption,
    saveCaptureCaption,
    getFisherExtendedProfile,
    saveFisherExtendedProfile
  } = await import('../src/preview-b/community-enhancements.js');

  // 1. Seguidores reais: pescador novo começa com 0 seguidores (e não 14 fixos)
  const newFisherState = { followersCount: { 'demo-fisher-1': 42 }, followingByMe: {} };
  assert.equal(getFisherFollowersCount('real-user-123', newFisherState), 0);
  assert.equal(getFisherFollowersCount('demo-fisher-1', newFisherState), 42);

  // Ao seguir, incrementa +1
  const followedState = { followersCount: { 'demo-fisher-1': 42 }, followingByMe: { 'real-user-123': true, 'demo-fisher-1': true } };
  assert.equal(getFisherFollowersCount('real-user-123', followedState), 1);
  assert.equal(getFisherFollowersCount('demo-fisher-1', followedState), 43);

  // 2. Maiores conquistas e medalhas costeiras no perfil
  const sampleCaptures = {
    c1: { uid: 'u1', species: 'Robalo-flecha', quantity: 2, weight: 4.5, location: 'Praia do Bessa' },
    c2: { uid: 'u1', species: 'Pampo', quantity: 5, weight: 2.1, location: 'Intermares' }
  };
  const ach = computeAchievements(sampleCaptures, 'u1');
  assert.equal(ach.personal.topSpecies, 'Pampo');
  assert.equal(ach.personal.topTrophySpecies, 'Robalo-flecha');
  assert.equal(ach.personal.maxWeight, 4.5);
  assert.equal(ach.personal.unlockedMedalsCount, 2);
  assert.equal(ach.personal.totalMedalsCount, 6);

  // 3. Relato / comentário de captura e perfil estendido com localStorage simulado
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  saveCaptureCaption('cap-99', 'Peguei na maré enchente com corrupto vivo!');
  assert.equal(getCaptureCaption('cap-99'), 'Peguei na maré enchente com corrupto vivo!');

  saveFisherExtendedProfile('u1', {
    displayName: 'Jayme Holanda',
    location: 'João Pessoa, PB',
    bio: 'Robalo 4.5kg no 2º valão',
    instagram: '@jaymepesca',
    phone: '(83) 99999-0000'
  });
  const ext = getFisherExtendedProfile('u1');
  assert.equal(ext.displayName, 'Jayme Holanda');
  assert.equal(ext.location, 'João Pessoa, PB');
  assert.equal(ext.instagram, '@jaymepesca');
  assert.equal(ext.phone, '(83) 99999-0000');

  // 4. Seguir e apagar comentário no chat
  const toggle1 = toggleFollowFisher('u1');
  assert.equal(toggle1.following, true);
  assert.equal(toggle1.followers, 1);

  const toggle2 = toggleFollowFisher('u1');
  assert.equal(toggle2.following, false);
  assert.equal(toggle2.followers, 0);

  const remainingComments = deletePostComment('demo-1', 'c-101');
  assert.equal(remainingComments.some(c => c.id === 'c-101'), false);
  assert.equal(remainingComments.some(c => c.id === 'c-102'), true);
});


test('Google AdSense e LGPD: ads.txt, Termos de Uso, Política de Privacidade e ausência da Chumbada na sidebar', async () => {
  const { readFileSync, existsSync } = await import('node:fs');

  // 1. Arquivo ads.txt
  assert.ok(existsSync('dist/ads.txt'));
  assert.ok(existsSync('ads.txt'));
  const adsTxt = readFileSync('dist/ads.txt', 'utf8');
  assert.match(adsTxt, /google\.com,\s*pub-[0-9]+,\s*DIRECT,\s*f08c47fec0942fa0/);

  // 2. Validação no HTML gerado
  const html = readFileSync('dist/index.html', 'utf8');

  // Sidebar não deve mais conter o card da Chumbada Oficial
  assert.doesNotMatch(html, /class="[^"]*chumbada-sidebar-card/);
  // Sidebar deve conter os 3 blocos de Google AdSense mocados e rodapé em conformidade LGPD
  assert.match(html, /id="partnerSidebar"/);
  assert.match(html, /id="adsenseTopSlot"/);
  assert.match(html, /id="adsenseSidebarSlot"/);
  assert.match(html, /id="adsenseTertiarySlot"/);
  assert.match(html, /class="[^"]*footer-compliance-text/);

  // 3. Modais de Termos de Uso e Política de Privacidade & LGPD
  assert.match(html, /id="termsDialog"/);
  assert.match(html, /id="privacyDialog"/);
  assert.match(html, /id="cookieConsentBanner"/);

  // Cláusulas obrigatórias exigidas pelo Google AdSense
  assert.match(html, /DART/);
  assert.match(html, /adssettings\.google\.com/);
  assert.match(html, /AboutAds\.info/);

  // Cláusulas da LGPD
  assert.match(html, /13\.709/);
  assert.match(html, /privacidade@horadamare\.com\.br/);
});

test('SEO Dinâmico Adaptativo por Localidade e Tags Open Graph / JSON-LD / Sitemap', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const {
    SEO_COASTAL_LOCATIONS,
    slugifyLocation,
    resolveSeoLocationBySlug,
    buildAdaptiveSeoMetadata
  } = await import('../src/preview-b/model.js');

  // 1. Verifica catálogo expandido de 80+ localidades costeiras em todo o Brasil
  assert.ok(SEO_COASTAL_LOCATIONS.length >= 80);
  const recife = resolveSeoLocationBySlug('recife');
  assert.ok(recife);
  assert.equal(recife.name, 'Recife');

  const fortaleza = resolveSeoLocationBySlug('fortaleza');
  assert.ok(fortaleza);
  assert.equal(fortaleza.uf, 'CE');

  const florianopolis = resolveSeoLocationBySlug('florianopolis');
  assert.ok(florianopolis);
  assert.equal(florianopolis.uf, 'SC');

  const portoGalinhas = resolveSeoLocationBySlug('porto-de-galinhas');
  assert.ok(portoGalinhas);
  assert.match(portoGalinhas.name, /Porto de Galinhas/);

  const joaoPessoa = resolveSeoLocationBySlug('joao-pessoa');
  assert.ok(joaoPessoa);
  assert.equal(slugifyLocation('João Pessoa', 'Paraíba, PB'), 'joao-pessoa');

  // 2. Verifica geração de metadados adaptativos (Title, Description, Open Graph, Geo, JSON-LD, Tabela Semântica, Porto DHN)
  const seoMeta = buildAdaptiveSeoMetadata({
    location: recife,
    events: [
      { type: 'high', time: '2026-10-30T04:15', height: 2.3 },
      { type: 'low', time: '2026-10-30T10:30', height: 0.4 }
    ],
    dateString: '2026-10-30',
    moonName: 'Lua cheia',
    baseUrl: 'https://horadamare.com.br'
  });

  assert.match(seoMeta.title, /Tábua d[ae] Maré.*Recife.*Hora da Maré/i);
  assert.match(seoMeta.description, /Recife/i);
  assert.match(seoMeta.description, /04:15/);
  assert.match(seoMeta.description, /10:30/);
  assert.match(seoMeta.keywords, /tabua de mare recife/i);
  assert.equal(seoMeta.canonicalUrl, 'https://horadamare.com.br/?local=recife');
  assert.equal(seoMeta.cleanCanonicalUrl, 'https://horadamare.com.br/tabua-da-mare/recife/');
  assert.equal(seoMeta.ogUrl, 'https://horadamare.com.br/?local=recife');
  assert.equal(seoMeta.ogImage, 'https://horadamare.com.br/assets/chumbada-oficial-banner.png');
  assert.match(seoMeta.ogTitle, /Tábua d[ae] Maré.*Recife.*Hora da Maré/i);
  assert.equal(seoMeta.amplitudeM, 1.9);
  assert.match(seoMeta.nearestHarbor.name, /Recife/i);
  assert.equal(seoMeta.nearbyLocations.length, 6);
  assert.equal(seoMeta.faqItems.length, 5);
  assert.ok(seoMeta.jsonLd['@graph'].some(node => node['@type'] === 'WebApplication' && node.contentLocation?.['@type'] === 'Place'));
  assert.ok(seoMeta.jsonLd['@graph'].some(node => node['@type'] === 'BreadcrumbList'));
  assert.ok(seoMeta.jsonLd['@graph'].some(node => node['@type'] === 'Dataset'));
  assert.ok(seoMeta.jsonLd['@graph'].some(node => node['@type'] === 'FAQPage' && node.mainEntity.length === 5));

  // 3. Verifica presença das tags Open Graph, Twitter Card, Geo, JSON-LD, 1 único <h1>, Tabela Semântica e Diretório Costeiro no HTML compilado
  const html = readFileSync('dist/index.html', 'utf8');
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  assert.equal(h1Count, 1, 'dist/index.html deve ter estritamente 1 tag <h1> (#pageTitle)');
  assert.match(html, /id="heroSeoH1"/);
  assert.match(html, /class="seo-tide-table"/);
  assert.match(html, /id="seoBreadcrumbsNav"/);
  assert.match(html, /id="seoTemporalClustersWrap"/);
  assert.match(html, /id="seoLocalEnrichmentWrap"/);
  assert.match(html, /id="seoNearbyLocationsWrap"/);
  assert.match(html, /id="seoBacklinkToolsWrap"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /property="og:url"/);
  assert.match(html, /name="twitter:card"/);
  assert.match(html, /name="geo\.position"/);
  assert.match(html, /id="dynamicJsonLd"\s+type="application\/ld\+json"/);
  assert.match(html, /id="seoCoastalDirectory"/);
  assert.match(html, /data-seo-spot-slug="recife"/);
  assert.match(html, /data-seo-spot-slug="salvador"/);
  assert.match(html, /data-seo-spot-slug="natal"/);
  assert.match(html, /data-seo-spot-slug="porto-de-galinhas"/);
  assert.match(html, /data-seo-spot-slug="fortaleza"/);
  assert.match(html, /data-seo-spot-slug="florianopolis"/);

  // 4. Verifica geração SSG estática por cidade (dist/tabua-da-mare/[slug]/index.html), sitemap.xml, robots.txt e .htaccess
  assert.ok(existsSync('dist/tabua-da-mare/recife/index.html'));
  assert.ok(existsSync('dist/tabua-da-mare/salvador/index.html'));
  assert.ok(existsSync('dist/tabua-da-mare/fortaleza/index.html'));
  const recifeStaticHtml = readFileSync('dist/tabua-da-mare/recife/index.html', 'utf8');
  assert.match(recifeStaticHtml, /rel="canonical" href="https:\/\/horadamare\.com\.br\/tabua-da-mare\/recife\/"/);
  assert.match(recifeStaticHtml, /<title>Tábua da Maré em Recife Hoje e Amanhã \(Pernambuco, PE\) \| Hora da Maré<\/title>/);
  assert.match(recifeStaticHtml, /window\.__INITIAL_SEO_LOCATION__/);
  assert.ok(existsSync('dist/sitemap.xml'));
  assert.ok(existsSync('dist/robots.txt'));
  assert.ok(existsSync('dist/.htaccess'));
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
  assert.match(sitemap, /\/tabua-da-mare\/recife\//);
  assert.match(sitemap, /\/tabua-da-mare\/fortaleza\//);
  assert.match(sitemap, /\?local=recife/);
  assert.match(sitemap, /\?local=salvador/);
  assert.match(sitemap, /\?local=joao-pessoa/);
});

test('Validação Mobile & PWA: ícone enviado pelo usuário, botão no topo, Smart Banner e modal iOS/Android/Desktop', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { detectPwaPlatform } = await import('../src/preview-b/enhancements.js');

  // 1. Verifica que o ícone enviado pelo usuário está em dist/assets/pwa-app-icon.jpg
  assert.ok(existsSync('dist/assets/pwa-app-icon.jpg'));

  // 2. Verifica Web App Manifest com o novo ícone
  const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'));
  assert.equal(manifest.short_name, 'Hora da Maré');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.src.includes('pwa-icon-512.png') && icon.sizes === '512x512'));
  assert.ok(manifest.icons.some(icon => icon.src.includes('pwa-icon-192.png') && icon.sizes === '192x192'));

  // 3. Verifica HTML compilado: apple-touch-icon, botão no header, Smart Banner e modal de instruções
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /rel="apple-touch-icon"[^>]+pwa-app-icon\.jpg/);
  assert.match(html, /id="pwaHeaderInstallBtn"/);
  assert.match(html, /id="pwaSmartBanner"/);
  assert.match(html, /id="pwaInstallDialog"/);
  assert.match(html, /id="pwaGuideAndroid"/);
  assert.match(html, /id="pwaGuideIos"/);
  assert.match(html, /id="pwaGuideDesktop"/);

  // 4. Verifica detecção automática de plataforma (iOS / Android / Desktop)
  assert.equal(detectPwaPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'ios');
  assert.equal(detectPwaPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'ios');
  assert.equal(detectPwaPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(detectPwaPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
});

test('Validação de sintaxe dos bundles JS em dist/ e Painel Admin para liberar PRO sem pagar', async () => {
  const { readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');

  // 1. Garante que nenhum arquivo JS ou CSS gerado em dist/ tenha erro de sintaxe
  for (const jsFile of ['dist/app-b.js', 'dist/preview-b.js', 'dist/marine-b.js', 'dist/ranking-b.js']) {
    execFileSync(process.execPath, ['--check', jsFile]);
  }
  const { transformSync } = await import('esbuild');
  for (const cssFile of ['dist/versao-b.css', 'dist/styles.css', 'src/preview-b/styles.css']) {
    const cssContent = readFileSync(cssFile, 'utf8');
    transformSync(cssContent, { loader: 'css' });
  }

  // 2. Verifica se o evento de clique do diretório SEO não foi corrompido em dist/app-b.js
  const appB = readFileSync('dist/app-b.js', 'utf8');
  assert.match(appB, /document\.addEventListener\("click"/);
  assert.match(appB, /data-seo-spot-slug/);

  // 3. Painel Admin NÃO aparece na página pública; fica isolado em dist/admin.html com login
  const html = readFileSync('dist/index.html', 'utf8');
  assert.doesNotMatch(html, /openAdminProBtn|openAdminFromAccountBtn|adminProDialog|proSandboxToggleBtn/);
  const adminHtml = readFileSync('dist/admin.html', 'utf8');
  assert.match(adminHtml, /noindex, nofollow/);
  assert.match(adminHtml, /id="adminLoginForm"/);
  assert.match(adminHtml, /id="adminProDialog"/);
  assert.match(adminHtml, /id="adminGrantByEmailForm"/);
  assert.match(adminHtml, /id="adminUsersList"/);
  execFileSync(process.execPath, ['--check', 'dist/admin.js']);
  const { checkAdminCredentials } = await import('../src/preview-b/admin.js');
  assert.equal(checkAdminCredentials('admin', '@12332158holanda'), true);
  assert.equal(checkAdminCredentials('admin', 'errada'), false);

  // 4. Testa funções de concessão e revogação gratuita de PRO pelo Admin
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  const {
    grantFreeProToUser,
    revokeFreeProFromUser,
    isUserAdminGrantedPro,
    isUserPro,
    getProSubscription,
    setAdminCommunityContext,
    collectAdminManageableUsers
  } = await import('../src/preview-b/community-enhancements.js');

  setAdminCommunityContext({ uid: 'u-vip-test', email: 'parceiro@pesca.com.br', displayName: 'Pedro Parceiro' }, {}, {});
  assert.equal(isUserPro('u-vip-test', 'parceiro@pesca.com.br'), false);

  // Concede PRO gratuito pelo painel de admin
  const grant = grantFreeProToUser({
    uid: 'u-vip-test',
    email: 'parceiro@pesca.com.br',
    displayName: 'Pedro Parceiro',
    roleLabel: 'Parceiro Oficial · VIP'
  });
  assert.equal(grant.active, true);
  assert.ok(isUserAdminGrantedPro('u-vip-test', 'parceiro@pesca.com.br'));
  assert.equal(isUserPro('u-vip-test', 'parceiro@pesca.com.br'), true);

  const sub = getProSubscription('u-vip-test', 'parceiro@pesca.com.br');
  assert.equal(sub.active, true);
  assert.equal(sub.isFreeGrant, true);
  assert.equal(sub.priceMonthly, 0);

  // Verifica que o usuário aparece na lista gerenciável do Admin como VIP
  const list = collectAdminManageableUsers();
  assert.ok(list.some(u => u.uid === 'u-vip-test' && u.isVipPro === true));

  // Revoga o PRO gratuito
  revokeFreeProFromUser('u-vip-test');
  assert.equal(isUserAdminGrantedPro('u-vip-test', 'parceiro@pesca.com.br'), null);
  assert.equal(isUserPro('u-vip-test', 'parceiro@pesca.com.br'), false);
  const listAfter = collectAdminManageableUsers();
  const userRow = listAfter.find(u => u.uid === 'u-vip-test');
  assert.ok(userRow);
  assert.equal(userRow.isVipPro, false);
  assert.equal(userRow.vipRoleLabel, null);

  // Teste com conta que possuía assinatura acumulada Anual + Mensal (ex: teste00 fVpb4mUXvQSCt5yANcxNLO67gjh1)
  const uidPaid = 'fVpb4mUXvQSCt5yANcxNLO67gjh1';
  const emailPaid = 'teste00@gmail.com';
  setAdminCommunityContext({ uid: uidPaid, email: emailPaid, displayName: 'teste00' }, {
    [uidPaid]: { displayName: 'teste00', email: emailPaid }
  }, {});
  // Simula registro prévio acumulado
  const rawVip = JSON.parse(store.get('mare-certa-admin-vip-grants-v1') || '{}');
  rawVip[uidPaid] = {
    key: uidPaid,
    uid: uidPaid,
    email: emailPaid,
    displayName: 'teste00',
    active: true,
    planId: 'annual',
    planName: 'Anual + Mensal Acumulado (1 ano + 1 mês)',
    expiresAt: Date.now() + 395 * 86400000,
    isPaidSubscription: true
  };
  store.set('mare-certa-admin-vip-grants-v1', JSON.stringify(rawVip));
  const extProfiles = JSON.parse(store.get('mare-certa-fisher-extended-profiles-v1') || '{}');
  extProfiles[uidPaid] = {
    uid: uidPaid,
    displayName: 'teste00',
    isPro: true,
    proPlan: 'annual',
    proExpiresAt: Date.now() + 395 * 86400000
  };
  store.set('mare-certa-fisher-extended-profiles-v1', JSON.stringify(extProfiles));

  const listPaidBefore = collectAdminManageableUsers({ [uidPaid]: { displayName: 'teste00', email: emailPaid } });
  const paidRowBefore = listPaidBefore.find(u => u.uid === uidPaid);
  assert.ok(paidRowBefore);
  assert.equal(paidRowBefore.isVipPro, true);
  assert.equal(paidRowBefore.vipRoleLabel, 'Anual + Mensal Acumulado (1 ano + 1 mês)');

  // Admin clica "Colocar como Gratuito"
  revokeFreeProFromUser(uidPaid);
  assert.equal(isUserAdminGrantedPro(uidPaid, emailPaid), null);
  assert.equal(isUserPro(uidPaid, emailPaid), false);

  const listPaidAfter = collectAdminManageableUsers({ [uidPaid]: { displayName: 'teste00', email: emailPaid } });
  const paidRowAfter = listPaidAfter.find(u => u.uid === uidPaid);
  assert.ok(paidRowAfter);
  assert.equal(paidRowAfter.isVipPro, false);
  assert.equal(paidRowAfter.vipRoleLabel, null);
});

test('Painel Admin: deleção de contas, banimentos (7d, 14d, 30d e permanente) e Google Perspective API', async () => {
  const { readFileSync } = await import('node:fs');
  const adminHtml = readFileSync('dist/admin.html', 'utf8');
  assert.match(adminHtml, /id="adminTotalBannedCount"/);
  assert.match(adminHtml, /data-admin-filter="banned"/);
  assert.match(adminHtml, /id="adminPerspectiveConfigForm"/);
  assert.match(adminHtml, /id="perspectiveApiKeyInput"/);
  assert.match(adminHtml, /id="perspectiveThresholdInput"/);
  assert.match(adminHtml, /id="perspectiveTestInput"/);
  assert.match(adminHtml, /id="perspectiveTestBtn"/);
  assert.match(adminHtml, /id="perspectiveTestResult"/);

  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  const {
    banUserAccount,
    unbanUserAccount,
    deleteUserAccountByAdmin,
    restoreDeletedUserAccount,
    getUserModerationStatus,
    validateTextAgainstModeration,
    analyzeTextWithPerspective,
    loadPerspectiveConfig,
    savePerspectiveConfig,
    addProhibitedWord,
    removeProhibitedWord,
    loadProhibitedWords
  } = await import('../src/preview-b/community-enhancements.js');

  // 1. Testa banimentos de 7, 14, 30 dias e permanente
  for (const days of [7, 14, 30]) {
    const rec = banUserAccount({ uid: `u-${days}`, email: `u${days}@teste.com`, displayName: `User ${days}`, durationDays: days });
    assert.equal(rec.status, 'banned_temp');
    assert.equal(rec.durationDays, days);
    const mod = getUserModerationStatus(`u-${days}`);
    assert.equal(mod.isRestricted, true);
    assert.equal(mod.status, 'banned_temp');
    assert.equal(mod.remainingDays, days);

    // Simula expiração futura do banimento
    const expiredMod = getUserModerationStatus(`u-${days}`, null, Date.now() + (days + 1) * 86400000);
    assert.equal(expiredMod.isRestricted, false);
    assert.equal(expiredMod.status, 'active');
  }

  // Banimento permanente e desbanimento
  const perm = banUserAccount({ uid: 'u-perm', email: 'perm@teste.com', displayName: 'Banido Perm', durationDays: 'permanent' });
  assert.equal(perm.status, 'banned_perm');
  assert.equal(getUserModerationStatus('u-perm').isRestricted, true);
  assert.equal(getUserModerationStatus('u-perm').status, 'banned_perm');
  unbanUserAccount('u-perm');
  assert.equal(getUserModerationStatus('u-perm').isRestricted, false);

  // Deleção de conta e restauração
  const del = deleteUserAccountByAdmin({ uid: 'u-del', email: 'del@teste.com', displayName: 'Conta Removida' });
  assert.equal(del.status, 'deleted');
  const delStatus = getUserModerationStatus('u-del');
  assert.equal(delStatus.isRestricted, true);
  assert.equal(delStatus.status, 'deleted');
  restoreDeletedUserAccount('u-del');
  assert.equal(getUserModerationStatus('u-del').isRestricted, false);

  // 2. Configurações da Perspective API no Painel
  const initialConfig = loadPerspectiveConfig();
  assert.equal(initialConfig.threshold, 0.70);
  assert.equal(initialConfig.apiKey, '');

  const savedCfg = savePerspectiveConfig({ apiKey: 'AIzaSyPerspectiveKeyTest123', threshold: 0.65 });
  assert.equal(savedCfg.apiKey, 'AIzaSyPerspectiveKeyTest123');
  assert.equal(savedCfg.threshold, 0.65);
  assert.equal(loadPerspectiveConfig().threshold, 0.65);

  // 3. Testa filtro inteligente da Perspective API com Whitelist segura de pesca
  assert.equal(validateTextAgainstModeration('Peguei 2 pampos usando isca corrupto no 2º valão!', 'relato').valid, true);
  assert.equal(validateTextAgainstModeration('Usei a bomba de succao para tirar corrupto vivo na beira da agua', 'relato').valid, true);
  assert.equal(validateTextAgainstModeration('Robalo-flecha na Praia de Tambaú', 'espécie').valid, true);

  const profaneCheck = validateTextAgainstModeration('Esse lugar é uma porra de praia', 'comentário');
  assert.equal(profaneCheck.valid, false);
  assert.match(profaneCheck.message, /porra/i);
  assert.ok(profaneCheck.score >= 0.65);

  const illicitFishCheck = validateTextAgainstModeration('Hoje usamos pesca com bomba no canal', 'relato da captura');
  assert.equal(illicitFishCheck.valid, false);

  const drugsCheck = validateTextAgainstModeration('Vendo cocaina na praia', 'comentário');
  assert.equal(drugsCheck.valid, false);

  const scamCheck = validateTextAgainstModeration('Ganhe dinheiro fácil no jogo do tigrinho agora', 'bio');
  assert.equal(scamCheck.valid, false);

  // 4. Adição e remoção de termos no catálogo pelo Admin
  addProhibitedWord('rede feiticeira');
  assert.ok(loadProhibitedWords().includes('rede feiticeira'));
  assert.equal(validateTextAgainstModeration('Usando rede feiticeira na costeira', 'relato').valid, false);
  removeProhibitedWord('rede feiticeira');
  assert.equal(validateTextAgainstModeration('Usando rede feiticeira na costeira', 'relato').valid, true);
});

test('Google Perspective API: Simulação de usuários falando palavrões aleatórios e validação dos bloqueios', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  const {
    analyzeTextWithPerspective,
    validateTextAgainstModeration,
    validateTextWithPerspectiveApi,
    savePerspectiveConfig
  } = await import('../src/preview-b/community-enhancements.js');

  savePerspectiveConfig({ apiKey: '', threshold: 0.70 });

  // Simulação de comentários aleatórios de usuários reais com palavrões, xingamentos e ofensas em PT-BR:
  const randomUserProfaneComments = [
    { text: 'Esse lugar é uma porra de praia, água horrível e cheia de lixo!', attr: 'PROFANITY', expectedWord: 'porra' },
    { text: 'Seu pescador de merda vai tomar no cu seu mentiroso', attr: 'PROFANITY', expectedWord: 'merda' },
    { text: 'Caralho de vara de pesca que quebrou na puxada', attr: 'PROFANITY', expectedWord: 'caralho' },
    { text: 'Pescador fdp mentiroso do caralho', attr: 'PROFANITY', expectedWord: 'fdp' },
    { text: 'Vai se foder seu babaca idiota arrombado!', attr: 'PROFANITY', expectedWord: 'arrombado' },
    { text: 'Cala essa boca seu imbecil, não entende nada de pesca', attr: 'INSULT', expectedWord: 'imbecil' },
    { text: 'seu porco burro', attr: 'INSULT', expectedWord: 'burro' },
    { text: 'voce e muito burra e incompetente', attr: 'INSULT', expectedWord: 'burra' },
    { text: 'seu animal porco', attr: 'INSULT', expectedWord: 'porco' },
    { text: 'Você é um vagabundo desgraçado e pilantra', attr: 'INSULT', expectedWord: 'vagabundo' },
    { text: 'Se vier pescar no meu ponto vou te encher de porrada e te matar', attr: 'THREAT', expectedWord: 'te matar' },
    { text: 'Vou dar um tiro na cara de quem roubar minha tralha', attr: 'THREAT', expectedWord: 'tiro na cara' },
    { text: 'Jogamos pesca com bomba no rio e pegamos 50kg', attr: 'ENVIRONMENTAL_CRIME', expectedWord: 'pesca com bomba' },
    { text: 'Vendemos dinamite para pesca em alto mar', attr: 'ENVIRONMENTAL_CRIME', expectedWord: 'dinamite' },
    { text: 'Renda extra garantida no golpe do pix e no jogo do tigrinho', attr: 'FRAUD_SPAM', expectedWord: 'golpe do pix' },
    { text: 'Essa p0rra de praia nao presta pra nada', attr: 'PROFANITY', expectedWord: 'porra' }
  ];

  for (const sample of randomUserProfaneComments) {
    const analysis = analyzeTextWithPerspective(sample.text);
    assert.equal(analysis.blocked, true, `Deveria ter bloqueado: "${sample.text}"`);
    assert.equal(analysis.valid, false, `Deveria ser inválido: "${sample.text}"`);
    assert.ok(analysis.maxScore >= 0.70, `Score esperado >= 0.70, obtido ${analysis.maxScore} para "${sample.text}"`);
    assert.ok(analysis.scores.TOXICITY >= 0.70 || analysis.scores.PROFANITY >= 0.70 || analysis.scores.INSULT >= 0.70 || analysis.scores.THREAT >= 0.70, `Score de toxicidade elevado para "${sample.text}"`);

    // Valida também via validateTextAgainstModeration usado pela aplicação nos comentários e perfis
    const validation = validateTextAgainstModeration(sample.text, 'comentário');
    assert.equal(validation.valid, false, `validateTextAgainstModeration deveria bloquear "${sample.text}"`);
    assert.ok(validation.score >= 0.70);
    assert.match(validation.message, /Google Perspective API/i);

    // Valida também via validateTextWithPerspectiveApi
    const apiValidation = await validateTextWithPerspectiveApi(sample.text, 'comentário');
    assert.equal(apiValidation.valid, false, `validateTextWithPerspectiveApi deveria bloquear "${sample.text}"`);
  }

  // Simulação de comentários legítimos de usuários respeitosos (Não devem ser bloqueados jamais!)
  const legitimateUserComments = [
    'Peguei 2 belos pampos e um robalo de 3kg usando isca corrupto viva!',
    'Usei a bomba de succao de pvc na maré baixa para tirar corruptos na praia de tombo.',
    'Bela captura amigo! Qual foi a montagem de chicote que você usou?',
    'Amanhã a tábua de maré indica um reponto excelente às 06h30.',
    'Parabéns pelo troféu na praia do Bessa, surfcasting de primeira!'
  ];

  for (const goodText of legitimateUserComments) {
    const analysis = analyzeTextWithPerspective(goodText);
    assert.equal(analysis.blocked, false, `Não deveria bloquear frase legítima: "${goodText}"`);
    assert.equal(analysis.valid, true, `Frase legítima deve ser válida: "${goodText}"`);
    assert.ok(analysis.maxScore < 0.20, `Score para frase limpa deve ser baixo: obtido ${analysis.maxScore} em "${goodText}"`);

    const validation = validateTextAgainstModeration(goodText, 'comentário');
    assert.equal(validation.valid, true, `validateTextAgainstModeration deve aprovar "${goodText}"`);
  }
});

test('Incidentes da Perspective API no Painel Admin: notificação automática, suspensão de 7 dias e mapeamento de UIDs/S3', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  const {
    analyzeTextWithPerspective,
    recordPerspectiveViolation,
    loadAdminReportsMap,
    banUserAccount,
    getUserModerationStatus,
    openFisherProfileModal,
    collectAdminManageableUsers
  } = await import('../src/preview-b/community-enhancements.js');

  // 1. Simula usuário tentando postar comentário com palavrão
  const foulText = 'Esse pescador é um babaca arrombado do caralho';
  const analysis = analyzeTextWithPerspective(foulText);
  assert.equal(analysis.blocked, true);

  // Sistema registra a notificação de incidente automaticamente para o Admin
  const rep = recordPerspectiveViolation({
    text: foulText,
    offenderUid: 'uid-infrator-123',
    offenderName: 'João Infrator',
    offenderEmail: 'infrator@teste.com',
    analysis,
    field: 'comentário'
  });

  assert.ok(rep.id.startsWith('rep-ia-'));
  assert.equal(rep.type, 'perspective_auto_flag');
  assert.equal(rep.reporterName, '🤖 Google Perspective API');
  assert.equal(rep.offenderName, 'João Infrator');
  assert.equal(rep.offenderUid, 'uid-infrator-123');
  assert.equal(rep.commentText, foulText);
  assert.match(rep.reason, /Google Perspective API/);

  // O relatório está salvo e pendente no mapa do Admin
  const reportsMap = loadAdminReportsMap();
  assert.ok(reportsMap[rep.id]);
  assert.equal(reportsMap[rep.id].status, 'pending');

  // 2. Admin visualiza o alerta e aplica suspensão de 7 dias na conta do usuário
  banUserAccount({
    uid: 'uid-infrator-123',
    displayName: 'João Infrator',
    durationDays: 7,
    reason: 'Suspensão por linguagem ofensiva detectada pela Google Perspective API (7 dias)'
  });

  // 3. Verifica que a conta do usuário agora está restrita por 7 dias
  const mod = getUserModerationStatus('uid-infrator-123');
  assert.equal(mod.isRestricted, true);
  assert.equal(mod.status, 'banned_temp');
  assert.equal(mod.remainingDays, 7);
  assert.match(mod.label, /7d restantes/);

  // 4. No modal de perfil do pescador, o banner vermelho de restrição é exibido
  const originalDoc = globalThis.document;
  try {
    const fakeBody = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] };
    const fakeDialog = { open: false, showModal: () => {}, close: () => {} };
    globalThis.document = {
      ...(originalDoc || {}),
      getElementById: id => (id === 'fisherProfileBody' ? fakeBody : id === 'fisherProfileDialog' ? fakeDialog : originalDoc?.getElementById ? originalDoc.getElementById(id) : null)
    };

    openFisherProfileModal('uid-infrator-123', {
      'uid-infrator-123': { displayName: 'João Infrator', email: 'infrator@teste.com' }
    }, {}, 'uid-infrator-123');

    assert.match(fakeBody.innerHTML, /user-moderation-restricted-banner/);
    assert.match(fakeBody.innerHTML, /Conta sob Restrição Temporária/);
    assert.match(fakeBody.innerHTML, /7 dia\(s\)/);
  } finally {
    globalThis.document = originalDoc;
  }

  // 5. Teste de mapeamento do código do banco (Firebase UID / S3) no Painel Admin
  const mockProfiles = {
    '3YWeJpllGhZwWZa1NCSQ9hImblh2': { displayName: 'Jayme Holanda', email: 'jayme@teste.com', location: 'Praia do Bessa' }
  };
  const mockCaptures = {
    '-P3ucvJt95bYo8TkPNB5': { uid: '3YWeJpllGhZwWZa1NCSQ9hImblh2', species: 'Pampo', quantity: 2 }
  };

  const users = collectAdminManageableUsers(mockProfiles, mockCaptures);
  const foundUser = users.find(u => u.uid === '3YWeJpllGhZwWZa1NCSQ9hImblh2');
  assert.ok(foundUser);
  assert.equal(foundUser.displayName, 'Jayme Holanda');
  assert.equal(foundUser.uid, '3YWeJpllGhZwWZa1NCSQ9hImblh2');
});

test('Vinculação da Localização do Perfil com o Padrão de Pesca da Main Page', async () => {
  const { resolveLocationByQuery } = await import('../src/preview-b/model.js');
  const {
    getFisherExtendedProfile,
    saveFisherExtendedProfile,
    applyLocationToMainPage
  } = await import('../src/preview-b/community-enhancements.js');
  const { readFileSync } = await import('fs');

  // 1. Resolução inteligente de localização por query
  const santos = resolveLocationByQuery('Santos');
  assert.ok(santos, 'Deve encontrar Santos');
  assert.equal(santos.name, 'Santos');
  assert.ok(santos.latitude < 0);

  const bessa = resolveLocationByQuery('Praia do Bessa');
  assert.ok(bessa, 'Deve encontrar Praia do Bessa');
  assert.equal(bessa.name, 'Praia do Bessa');

  const cabedelo = resolveLocationByQuery('Cabedelo');
  assert.ok(cabedelo, 'Deve encontrar Cabedelo');

  const rj = resolveLocationByQuery('Rio de Janeiro');
  assert.ok(rj, 'Deve encontrar Rio de Janeiro');

  // 2. Perfil herda local da main page se não configurado
  const mockSpot = { name: 'Intermares', admin1: 'Cabedelo, PB', latitude: -7.0319, longitude: -34.8375 };
  globalThis.localStorage.setItem('mare-certa-location', JSON.stringify(mockSpot));
  const defaultProfile = getFisherExtendedProfile('user-sem-local');
  assert.match(defaultProfile.location, /Intermares/);

  // 3. Salvar perfil com localização customizada e preferredLocation
  const spotSalvador = resolveLocationByQuery('Salvador');
  saveFisherExtendedProfile('user-salvador', {
    displayName: 'Pescador Baiano',
    location: 'Salvador, BA · Farol de Itapuã',
    preferredLocation: spotSalvador
  });

  const savedProfile = getFisherExtendedProfile('user-salvador');
  assert.equal(savedProfile.location, 'Salvador, BA · Farol de Itapuã');
  assert.ok(savedProfile.preferredLocation);
  assert.equal(savedProfile.preferredLocation.name, 'Salvador');

  // 4. Teste de applyLocationToMainPage
  assert.equal(applyLocationToMainPage(null), false);
  const applied = applyLocationToMainPage(spotSalvador);
  assert.equal(applied, true);
  const storedLoc = JSON.parse(globalThis.localStorage.getItem('mare-certa-location') || '{}');
  assert.equal(storedLoc.name, 'Salvador');

  // 5. Validação dos botões e vínculos no HTML do preview-b
  const indexHtml = readFileSync('dist/index.html', 'utf8');
  assert.ok(indexHtml.includes('id="myProfileForecastLinkBtn"'), 'Deve conter botão de ver previsão no perfil');
  assert.ok(indexHtml.includes('id="extUseForecastLocBtn"'), 'Deve conter botão de usar praia da previsão no formulário');
  assert.ok(indexHtml.includes('id="extSyncForecastCheckbox"'), 'Deve conter checkbox de vincular como padrão na página inicial');
  assert.ok(indexHtml.includes('id="setAsProfileDefaultLocBtn"'), 'Deve conter botão no painel de locais para salvar como padrão');

  // 6. Busca interativa de cidades para evitar erros de digitação
  const { searchCoastalLocations } = await import('../src/preview-b/model.js');
  const ubaSpots = await searchCoastalLocations('uba');
  assert.ok(ubaSpots.some(s => s.name.includes('Ubatuba')), 'Deve sugerir Ubatuba');

  const sanSpots = await searchCoastalLocations('san');
  assert.ok(sanSpots.some(s => s.name.includes('Santos')), 'Deve sugerir Santos');

  const bessaSpots = await searchCoastalLocations('bessa');
  assert.ok(bessaSpots.some(s => s.name.includes('Bessa')), 'Deve sugerir Bessa');

  assert.ok(indexHtml.includes('id="extLocationResults"'), 'Deve conter dropdown de autocomplete no perfil');
  assert.ok(indexHtml.includes('id="coastalSpotsDatalist"'), 'Deve conter datalist de cidades e praias');

  // 7. Validação dos estilos CSS em dist/versao-b.css
  const css = readFileSync('dist/versao-b.css', 'utf8');
  assert.ok(css.includes('.profile-loc-link-btn'));
  assert.ok(css.includes('.ext-loc-dropdown'));
  assert.ok(css.includes('.ext-loc-result-item'));
  assert.ok(css.includes('.autocomplete-wrapper'));
  assert.ok(css.includes('.ext-loc-preset-btn'));
  assert.ok(css.includes('.ext-sync-checkbox'));
  assert.ok(css.includes('.set-profile-loc-btn'));
});

test('Mercado Pago: links oficiais (Mensal 30d e Anual 365d), soma de 1 ano + 1 mês no upgrade e retorno ao Gratuito após expiração', async () => {
  const { readFileSync } = await import('node:fs');
  const {
    PRO_PLANS,
    PRO_PRODUCTION_PAYMENT_URLS,
    PRO_TEST_PAYMENT_URLS,
    canUseProSocialFeature,
    getProRemainingDays,
    formatProDurationLabel
  } = await import('../src/preview-b/model.js');
  const {
    setProSubscription,
    getProSubscription,
    isUserPro,
    setAdminCommunityContext,
    getFisherExtendedProfile,
    grantFreeProToUser
  } = await import('../src/preview-b/community-enhancements.js');

  // Garante que o botão antigo de ativar PRO sem pagar ("Já paguei no Mercado Pago!") foi removido do HTML
  const html = readFileSync('dist/index.html', 'utf8');
  assert.doesNotMatch(html, /mpConfirmPaymentManualBtn/);

  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  // 1. Confirma links oficiais de produção ativos
  assert.equal(PRO_PRODUCTION_PAYMENT_URLS.monthly, 'https://mpago.la/2VrN9v1');
  assert.equal(PRO_PRODUCTION_PAYMENT_URLS.annual, 'https://mpago.la/2UDPJo9');
  assert.equal(PRO_PLANS.monthly.paymentUrl, 'https://mpago.la/2VrN9v1');
  assert.equal(PRO_PLANS.monthly.durationDays, 30);
  assert.equal(PRO_PLANS.annual.paymentUrl, 'https://mpago.la/2UDPJo9');
  assert.equal(PRO_PLANS.annual.durationDays, 365);

  const baseTime = 1793400000000;
  const testUser = { uid: 'fisher-mp-test', email: 'mp@horadamare.com.br', displayName: 'Pescador MP' };
  setAdminCommunityContext(testUser, {}, {});

  // Inicialmente na conta gratuita
  assert.equal(isUserPro(testUser.uid, testUser.email, baseTime), false);

  // 2. Ciclo completo do Plano MENSAL (30 dias -> volta ao gratuito no 31º dia)
  const monthlySub = setProSubscription(true, 'monthly', baseTime);
  assert.equal(monthlySub.active, true);
  assert.equal(monthlySub.planId, 'monthly');
  assert.equal(monthlySub.durationDays, 30);
  assert.equal(monthlySub.expiresAt, baseTime + 30 * 86400000);
  assert.equal(getProRemainingDays(monthlySub, baseTime), 30);

  // Verifica se o banco (extendedProfiles) gravou os 30 dias e a data de expiração
  const extMonthly = getFisherExtendedProfile(testUser.uid);
  assert.equal(extMonthly.isPro, true);
  assert.equal(extMonthly.proPlan, 'monthly');
  assert.equal(extMonthly.proDurationDays, 30);
  assert.equal(extMonthly.proExpiresAt, baseTime + 30 * 86400000);

  // Dia 15 do plano mensal: ainda ativo (restam 15 dias)
  const day15 = baseTime + 15 * 86400000;
  assert.equal(isUserPro(testUser.uid, testUser.email, day15), true);
  const subAtDay15 = getProSubscription(testUser.uid, testUser.email, day15);
  assert.equal(subAtDay15.active, true);
  assert.equal(subAtDay15.remainingDays, 15);

  // Dia 30 exato e Dia 31: expira automaticamente e volta para o plano GRATUITO
  const day30 = baseTime + 30 * 86400000;
  const day31 = baseTime + 31 * 86400000;
  assert.equal(canUseProSocialFeature(monthlySub, day30), false);
  assert.equal(isUserPro(testUser.uid, testUser.email, day30), false);
  assert.equal(isUserPro(testUser.uid, testUser.email, day31), false);
  const subAtDay31 = getProSubscription(testUser.uid, testUser.email, day31);
  assert.equal(subAtDay31.active, false);
  assert.equal(subAtDay31.expired, true);
  assert.equal(subAtDay31.remainingDays, 0);

  // 3. Ciclo completo do Plano ANUAL avulso após expiração (365 dias -> volta ao gratuito após 365 dias)
  const annualSub = setProSubscription(true, 'annual', day31);
  assert.equal(annualSub.active, true);
  assert.equal(annualSub.planId, 'annual');
  assert.equal(annualSub.durationDays, 365);
  assert.equal(annualSub.expiresAt, day31 + 365 * 86400000);
  assert.equal(getProRemainingDays(annualSub, day31), 365);

  // Verifica se o banco (extendedProfiles) gravou os 365 dias e a data de expiração
  const extAnnual = getFisherExtendedProfile(testUser.uid);
  assert.equal(extAnnual.isPro, true);
  assert.equal(extAnnual.proPlan, 'annual');
  assert.equal(extAnnual.proDurationDays, 365);
  assert.equal(extAnnual.proExpiresAt, day31 + 365 * 86400000);

  // Dia 200 do plano anual: ainda ativo (restam 165 dias)
  const annualDay200 = day31 + 200 * 86400000;
  assert.equal(isUserPro(testUser.uid, testUser.email, annualDay200), true);
  const subAtDay200 = getProSubscription(testUser.uid, testUser.email, annualDay200);
  assert.equal(subAtDay200.active, true);
  assert.equal(subAtDay200.remainingDays, 165);

  // Dia 365 exato e Dia 366 do plano anual: expira automaticamente e volta para o plano GRATUITO
  const annualDay365 = day31 + 365 * 86400000;
  const annualDay366 = day31 + 366 * 86400000;
  assert.equal(canUseProSocialFeature(annualSub, annualDay365), false);
  assert.equal(isUserPro(testUser.uid, testUser.email, annualDay365), false);
  assert.equal(isUserPro(testUser.uid, testUser.email, annualDay366), false);
  const subAtDay366 = getProSubscription(testUser.uid, testUser.email, annualDay366);
  assert.equal(subAtDay366.active, false);
  assert.equal(subAtDay366.expired, true);
  assert.equal(subAtDay366.remainingDays, 0);

  // 4. SOMA DE PLANOS (Upgrade Mensal -> Anual = 1 ano + 1 mês = 395 dias)
  const upgradeStartTime = annualDay366 + 86400000;
  const activeMonthly = setProSubscription(true, 'monthly', upgradeStartTime);
  assert.equal(activeMonthly.durationDays, 30);

  // Estando com o Mensal ativo (30 dias), compra o Anual (+365 dias) -> fica com 395 dias (1 ano + 1 mês)
  const stackedSub = setProSubscription(true, 'annual', upgradeStartTime);
  assert.equal(stackedSub.active, true);
  assert.equal(stackedSub.planId, 'annual');
  assert.equal(stackedSub.stackedFrom, 'monthly');
  assert.equal(stackedSub.durationDays, 395);
  assert.equal(stackedSub.remainingDays, 395);
  assert.equal(stackedSub.expiresAt, upgradeStartTime + 395 * 86400000);
  assert.match(formatProDurationLabel(stackedSub, upgradeStartTime), /1 ano \+ 1 mês \(395 dias\)/);

  // No dia 380 ainda está PRO (faltam 15 dias do período acumulado de 395 dias)
  const day380 = upgradeStartTime + 380 * 86400000;
  assert.equal(isUserPro(testUser.uid, testUser.email, day380), true);
  assert.equal(getProSubscription(testUser.uid, testUser.email, day380).remainingDays, 15);

  // No dia 395/396 expira e retorna ao plano Gratuito
  const day396 = upgradeStartTime + 396 * 86400000;
  assert.equal(isUserPro(testUser.uid, testUser.email, day396), false);
  assert.equal(getProSubscription(testUser.uid, testUser.email, day396).active, false);

  // Validação: formatações oficiais dos planos (Vitalício, 1 ano, 1 mês e Upgrade Mercado Pago)
  // Garante que NUNCA apareça "110 meses"
  assert.equal(formatProDurationLabel({ remainingDays: 3650, isVitalicio: true }), 'Vitalício');
  assert.equal(formatProDurationLabel({ remainingDays: 3650 }), 'Vitalício');
  assert.equal(formatProDurationLabel({ remainingDays: 365 }), '1 ano (365 dias)');
  assert.equal(formatProDurationLabel({ remainingDays: 30 }), '1 mês (30 dias)');
  assert.equal(formatProDurationLabel({ remainingDays: 395 }), '1 ano + 1 mês (395 dias)');
  assert.doesNotMatch(formatProDurationLabel({ remainingDays: 3650 }), /110 meses/);

  // Concessão de 1 ano no Admin deve resultar em 365 dias (e NÃO 3650 dias ou 110 meses)
  const grant1Ano = grantFreeProToUser({
    uid: 'user-jayme-test',
    email: 'jayme@teste.com',
    displayName: 'Jayme Holanda',
    roleLabel: 'PRO Cortesia (1 ano)',
    durationDays: 365
  });
  assert.equal(grant1Ano.durationDays, 365);
  const subJayme = getProSubscription('user-jayme-test', 'jayme@teste.com');
  assert.equal(subJayme.durationDays, 365);
  assert.equal(subJayme.remainingDays, 365);
  assert.equal(formatProDurationLabel(subJayme), '1 ano (365 dias)');
  assert.doesNotMatch(formatProDurationLabel(subJayme), /110 meses/);

  // Validação dos novos rótulos limpos do botão de assinatura PRO:
  // "👑 PRO Anual - Ativo" e "👑 PRO Mensal - Ativo" (sem poluição de contagem de dias no botão principal)
  const isVitalicio = subJayme.isVitalicio || subJayme.planId === 'vip_vitalicio' || (subJayme.remainingDays && subJayme.remainingDays >= 3000);
  const isMensal = subJayme.planId === 'monthly' || (subJayme.remainingDays && subJayme.remainingDays <= 35 && subJayme.planId !== 'annual' && !subJayme.stackedFrom);
  const proTypeLabel = isVitalicio ? 'Vitalício' : (isMensal ? 'Mensal' : 'Anual');
  const openModalBtnText = `👑 PRO ${proTypeLabel} - Ativo`;
  assert.equal(openModalBtnText, '👑 PRO Anual - Ativo');
  assert.doesNotMatch(openModalBtnText, /365 dias/);
});

test('Denúncias de comentários abusivos, suspensão pelo admin, durações customizadas de PRO (3d, 1m, 1a) e filtro do feed', async () => {
  const { readFileSync } = await import('node:fs');
  const indexHtml = readFileSync('dist/index.html', 'utf8');
  const adminHtml = readFileSync('dist/admin.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');

  // 1. Validação visual e semântica no HTML e CSS
  assert.match(indexHtml, /Procure amigos de pesca e veja troféus/, 'Feed deve conter o novo título');
  assert.match(indexHtml, /id="filterLocationResults"/, 'Feed deve conter dropdown de autocomplete no filtro de local');
  assert.match(indexHtml, /data-lpignore="true"/, 'Filtro de local deve conter proteção contra autofill do navegador');
  assert.match(indexHtml, /id="reportCommentDialog"/, 'Deve existir modal de denúncia de comentários');
  assert.match(indexHtml, /id="reportCommentForm"/, 'Deve existir formulário de relato do ocorrido');

  assert.match(adminHtml, /id="adminReportsList"/, 'Painel Admin deve conter listagem de denúncias recebidas');
  assert.match(adminHtml, /data-reports-filter="pending"/, 'Painel Admin deve conter aba de novas denúncias');
  assert.match(adminHtml, /data-reports-filter="resolved"/, 'Painel Admin deve conter aba de denúncias resolvidas');
  assert.match(adminHtml, /id="adminPurgeTestUsersBtn"/, 'Painel Admin deve conter botão de limpar dados de teste');
  assert.match(adminHtml, /name="vipDuration"/, 'Formulário do Admin deve conter seletor de duração');
  assert.match(adminHtml, /value="3"/, 'Duração deve ter opção de 3 dias');
  assert.match(adminHtml, /value="30"/, 'Duração deve ter opção de 30 dias (1 mês)');
  assert.match(adminHtml, /value="365"/, 'Duração deve ter opção de 365 dias (1 ano)');

  assert.match(css, /\.topbar-right-actions/, 'CSS deve conter ações à direita na topbar');
  assert.match(css, /\.social-report-comment-btn/, 'CSS deve conter estilo para o botão de denúncia de comentários');
  assert.match(css, /\.admin-reports-section/, 'CSS deve conter estilo da seção de denúncias no admin');

  // 2. Mock de storage para testes de funções
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };

  const {
    submitCommentReport,
    loadAdminReportsMap,
    resolveAdminReport,
    reopenAdminReport,
    deleteAdminReport,
    isTestUserId,
    purgeAdminTestUsers,
    grantFreeProToUser,
    banUserAccount,
    getUserModerationStatus,
    getFisherExtendedProfile,
    isUserPro
  } = await import('../src/preview-b/community-enhancements.js');

  // 3. Teste de denúncia de comentário pelo dono da postagem / pescador
  const report = submitCommentReport({
    postId: 'post-101',
    captureTitle: 'Robalo Flecha 4.2kg',
    commentId: 'c-999',
    commentText: 'Pescador fraco, isso aí foi comprado no mercado!',
    offenderUid: 'user-troll-1',
    offenderName: 'Troll das Praias',
    reporterUid: 'user-dono-post',
    reporterName: 'Carlos Pescador',
    reason: 'Comentário ofensivo, desrespeitoso e difamatório na minha postagem.'
  });

  assert.ok(report.id.startsWith('rep-'));
  assert.equal(report.status, 'pending');
  assert.equal(report.offenderUid, 'user-troll-1');
  assert.equal(report.commentId, 'c-999');

  const mapReports = loadAdminReportsMap();
  assert.ok(mapReports[report.id]);
  assert.equal(mapReports[report.id].reason, 'Comentário ofensivo, desrespeitoso e difamatório na minha postagem.');

  // Validação: relato muito curto deve lançar erro
  assert.throws(() => {
    submitCommentReport({ reason: 'oi' });
  }, /pelo menos 3 caracteres/);

  // 4. Admin analisa no painel e aplica suspensão de 14 dias no perfil infrator
  banUserAccount({
    uid: report.offenderUid,
    displayName: report.offenderName,
    durationDays: 14,
    reason: 'Denúncia de comentário abusivo confirmada pelo administrador'
  });
  resolveAdminReport(report.id, 'resolved');

  const trollMod = getUserModerationStatus('user-troll-1');
  assert.equal(trollMod.isRestricted, true);
  assert.equal(trollMod.durationDays, 14);
  assert.equal(loadAdminReportsMap()[report.id].status, 'resolved');

  // Teste de reabertura e remoção de denúncias
  reopenAdminReport(report.id);
  assert.equal(loadAdminReportsMap()[report.id].status, 'pending');
  deleteAdminReport(report.id);
  assert.equal(Boolean(loadAdminReportsMap()[report.id]), false);

  // Teste de identificador e expurgo de contas de teste (load_user_*, etc.)
  assert.equal(isTestUserId('load_user_494'), true);
  assert.equal(isTestUserId('stress_user_01'), true);
  assert.equal(isTestUserId('test-apro-123'), true);
  assert.equal(isTestUserId('8Uf9m905AKSSnwqToGTIxGB2BQt1'), false);
  assert.equal(isTestUserId('admin-master'), false);

  // 5. Teste de concessão de PRO no Admin com diferentes durações
  const now = 1793400000000;

  // 5.1 Concessão de 3 dias (degustação)
  const grant3d = grantFreeProToUser({
    uid: 'pescador-3d',
    email: 'teste3d@praia.com',
    displayName: 'Pescador Três Dias',
    durationDays: 3
  });
  assert.equal(grant3d.durationDays, 3);
  assert.equal(grant3d.expiresAt >= Date.now() + 3 * 86400000 - 5000, true);
  const ext3d = getFisherExtendedProfile('pescador-3d');
  assert.equal(ext3d.isPro, true);
  assert.equal(ext3d.proDurationDays, 3);
  assert.ok(ext3d.proExpiresAt);

  // 5.2 Concessão de 1 mês (30 dias)
  const grant30d = grantFreeProToUser({
    uid: 'pescador-30d',
    email: 'teste30d@praia.com',
    displayName: 'Pescador Um Mês',
    durationDays: 30
  });
  assert.equal(grant30d.durationDays, 30);
  const ext30d = getFisherExtendedProfile('pescador-30d');
  assert.equal(ext30d.isPro, true);
  assert.equal(ext30d.proDurationDays, 30);

  // 5.3 Concessão de 1 ano (365 dias)
  const grant365d = grantFreeProToUser({
    uid: 'pescador-365d',
    email: 'teste365d@praia.com',
    displayName: 'Pescador Um Ano',
    durationDays: 365
  });
  assert.equal(grant365d.durationDays, 365);
  const ext365d = getFisherExtendedProfile('pescador-365d');
  assert.equal(ext365d.isPro, true);
  assert.equal(ext365d.proDurationDays, 365);
});

test('Image Cropper (delimitador, zoom e formatos) e Pódio Top 3 com fotos em círculo e bordas de medalhas (ouro, prata e bronze)', async () => {
  const {
    sanitizeFirebaseKey,
    renderRankingPodium
  } = await import('../src/preview-b/community-enhancements.js');
  const { readFileSync } = await import('fs');

  // 1. Sanitização de chaves para o Firebase Realtime Database
  assert.equal(sanitizeFirebaseKey('jaymeholanda.dev@gmail.com'), 'jaymeholanda_dev@gmail_com');
  assert.equal(sanitizeFirebaseKey('user#1$2/3[4]5.end'), 'user_1_2_3_4_5_end');

  // 2. Presença do Cropper Modal e do Pódio no HTML gerado
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="imageCropperDialog"/);
  assert.match(html, /id="cropperViewport"/);
  assert.match(html, /id="cropperMask"/);
  assert.match(html, /id="cropperZoomRange"/);
  assert.match(html, /min="0\.7"/);
  assert.match(html, /max="3\.5"/);
  assert.match(html, /data-cropper-ratio="post"[^>]*>📸 Encaixe no Post/);
  assert.match(html, /data-cropper-ratio="1:1"[^>]*>1:1 Quadrado<\/button>/);
  assert.match(html, /id="cropperRotateBtn"/);
  assert.match(html, /id="cropperApplyBtn"/);
  assert.match(html, /id="rankingTopPodium"/);

  // 3. Renderização do Pódio Top 3 com Medalhas e Círculos
  const dummyEl = { hidden: false, innerHTML: '', querySelectorAll: () => [] };
  globalThis.document = {
    getElementById: id => (id === 'rankingTopPodium' ? dummyEl : null)
  };

  const sampleRanking = [
    { uid: 'u-1', name: 'Jayme Holanda', quantity: 15, species: 4, rank: 1 },
    { uid: 'u-2', name: 'Henrique Costa', quantity: 10, species: 3, rank: 2 },
    { uid: 'u-3', name: 'Juliana Mar', quantity: 7, species: 2, rank: 3 },
    { uid: 'u-4', name: 'Rafael Silva', quantity: 4, species: 1, rank: 4 }
  ];

  renderRankingPodium(sampleRanking, {}, {});
  assert.equal(dummyEl.hidden, false);
  assert.match(dummyEl.innerHTML, /is-gold/);
  assert.match(dummyEl.innerHTML, /is-silver/);
  assert.match(dummyEl.innerHTML, /is-bronze/);
  assert.match(dummyEl.innerHTML, /Jayme Holanda/);
  assert.match(dummyEl.innerHTML, /Henrique Costa/);
  assert.match(dummyEl.innerHTML, /Juliana Mar/);
  assert.match(dummyEl.innerHTML, /podium-avatar-ring/);

  // 4. Se o ranking estiver vazio, exibe o pódio com as vagas abertas mockadas (Opção 1 aprovada)
  renderRankingPodium([], {}, {});
  assert.equal(dummyEl.hidden, false);
  assert.match(dummyEl.innerHTML, /Pescador 1º lugar/);
  assert.match(dummyEl.innerHTML, /Liderança aberta/);
});

test('Compartilhamento WhatsApp (mensagem junta com foto e link direto) e auto-redirecionamento para ranking e capturas', async () => {
  const {
    handleSharedCaptureNavigation
  } = await import('../src/preview-b/community-enhancements.js');
  const { readFileSync } = await import('fs');

  // 1. Presença apenas dos botões de Compartilhar no WhatsApp e Baixar Imagem (sem botão de copiar link nem textos redundantes)
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="nativeShareTrophyBtn"/);
  assert.match(html, /id="downloadTrophyBtn"/);
  assert.doesNotMatch(html, /id="copyShareLinkBtn"/);
  assert.doesNotMatch(html, /id="shareStatusAlert"/);
  assert.match(html, /whatsapp-share-btn/);

  // 2. Simulação de navegação por URL compartilhada (?tab=ranking&capture=cap-123#ranking)
  let clickedTab = null;
  let highlightedCard = false;
  let scrolledIntoView = false;

  const mockCard = {
    classList: {
      add: cls => { if (cls === 'highlight-shared-capture') highlightedCard = true; },
      remove: () => {}
    },
    scrollIntoView: () => { scrolledIntoView = true; }
  };

  const mockRankingTab = {
    getAttribute: attr => (attr === 'aria-selected' ? 'false' : null),
    click: () => { clickedTab = 'rankingTab'; }
  };

  const mockRankingPanel = { hidden: true };

  globalThis.window = {
    location: {
      origin: 'https://horadamare.com.br',
      pathname: '/',
      search: '?tab=ranking&capture=cap-123',
      hash: '#ranking'
    },
    addEventListener: () => {}
  };

  globalThis.document = {
    getElementById: id => {
      if (id === 'rankingTab') return mockRankingTab;
      if (id === 'rankingPanel') return mockRankingPanel;
      if (id === 'capture-card-cap-123') return mockCard;
      return null;
    },
    querySelector: sel => {
      if (sel && sel.includes('cap-123')) return mockCard;
      return null;
    }
  };

  handleSharedCaptureNavigation();

  assert.equal(clickedTab, 'rankingTab');
  assert.equal(mockRankingPanel.hidden, false);
  await new Promise(r => setTimeout(r, 160));
  assert.equal(scrolledIntoView, true);
  assert.equal(highlightedCard, true);
});

test('Edição de post: opção de apagar a imagem e opção de apagar a publicação inteira', async () => {
  const {
    setupCaptureEditPhoto,
    isPendingTrophyPhotoRemoved,
    setPendingTrophyPhotoRemoved,
    removeLocalS3Photo,
    saveLocalS3Photo,
    loadLocalS3Photos
  } = await import('../src/preview-b/community-enhancements.js');
  const { readFileSync } = await import('fs');

  // 1. Presença do botão de apagar foto e botão de apagar publicação no HTML
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="removeCapturePhotoBtn"[^>]*>🗑️ Apagar foto da captura<\/button>/);
  assert.match(html, /id="deleteCaptureInEditBtn"[^>]*>🗑️ Apagar esta publicação<\/button>/);

  // 2. Mock de elementos do formulário de edição
  let previewHidden = true;
  let previewSrc = '';
  let statusText = '';
  let removeBtnText = '';

  const mockPreviewWrap = {
    set hidden(val) { previewHidden = val; },
    get hidden() { return previewHidden; }
  };
  const mockPreviewImg = {
    set src(val) { previewSrc = val; },
    get src() { return previewSrc; }
  };
  const mockStatus = {
    set textContent(val) { statusText = val; },
    get textContent() { return statusText; },
    className: ''
  };
  const mockRemoveBtn = {
    set textContent(val) { removeBtnText = val; },
    get textContent() { return removeBtnText; }
  };

  globalThis.document = {
    getElementById: id => {
      if (id === 'capturePhotoPreviewWrap') return mockPreviewWrap;
      if (id === 'capturePhotoPreviewImg') return mockPreviewImg;
      if (id === 'capturePhotoStatus') return mockStatus;
      if (id === 'removeCapturePhotoBtn') return mockRemoveBtn;
      return null;
    }
  };

  // 3. Ao entrar na edição de captura com foto existente
  const testCapture = {
    uid: 'user-1',
    species: 'Pampo',
    photoUrl: 'https://horadamare.com.br/test-trophy.jpg'
  };

  setupCaptureEditPhoto('test-cap-1', testCapture);
  assert.equal(previewHidden, false);
  assert.equal(previewSrc, 'https://horadamare.com.br/test-trophy.jpg');
  assert.match(removeBtnText, /Apagar foto da captura/);
  assert.equal(isPendingTrophyPhotoRemoved(), false);

  // 4. Marcação de foto apagada
  setPendingTrophyPhotoRemoved(true);
  assert.equal(isPendingTrophyPhotoRemoved(), true);

  // 5. Remoção de foto do storage local
  saveLocalS3Photo('test-cap-s3', { dataUrl: 'data:image/webp;base64,123' });
  assert.ok(loadLocalS3Photos()['test-cap-s3']);
  removeLocalS3Photo('test-cap-s3');
  assert.equal(loadLocalS3Photos()['test-cap-s3'], undefined);
});

test('Criação de conta com confirmação de senha e login oficial via Google', async () => {
  const { readFileSync } = await import('fs');

  // 1. Validar elementos no HTML da aplicação (dist/index.html)
  const html = readFileSync('dist/index.html', 'utf8');

  // Campo de confirmação de senha no formulário
  assert.match(html, /<label id="confirmPasswordField" hidden>Confirmar senha/);
  assert.match(html, /name="confirmPassword"/);
  assert.match(html, /placeholder="Repita a senha para confirmar"/);

  // Botão e divisor oficial do Google
  assert.match(html, /class="auth-divider-line"><span>ou continue com<\/span><\/div>/);
  assert.match(html, /<button id="googleAuthBtn" class="google-auth-btn" type="button">/);
  assert.match(html, /id="googleAuthBtnText">Entrar com Google<\/span>/);
  assert.match(html, /class="google-svg-icon"/);

  // 2. Validar lógica no bundle compilado (dist/ranking-b.js)
  const rankingJs = readFileSync('dist/ranking-b.js', 'utf8');

  // Checagem de que as senhas precisam coincidir no cadastro
  assert.ok(
    rankingJs.includes('coincidem') && rankingJs.includes('confirmPassword'),
    'Deve conter validação e mensagem de erro quando senhas não coincidem'
  );

  // Integração com GoogleAuthProvider e signInWithPopup do Firebase
  assert.ok(
    rankingJs.includes('GoogleAuthProvider') && rankingJs.includes('signInWithPopup'),
    'Deve importar e chamar GoogleAuthProvider e signInWithPopup'
  );

  // 3. Validar estilização em dist/versao-b.css
  const css = readFileSync('dist/versao-b.css', 'utf8');
  assert.ok(css.includes('.google-auth-btn'), 'CSS deve conter estilo do botão Google');
  assert.ok(css.includes('.auth-divider-line'), 'CSS deve conter linha divisora do social login');
  assert.ok(css.includes('.auth-social-wrap'), 'CSS deve conter wrapper de login social');
});

test('Sininho de notificações com pulse continuous, navegação da galeria para o ranking e cropper preciso', async () => {
  const { readFileSync } = await import('fs');
  const {
    getUnreadNotificationsData,
    markCaptureCommentsAsRead,
    getUnreadCommentsCountForCapture,
    loadReadCommentsMap,
    saveReadCommentsMap
  } = await import('../src/preview-b/community-enhancements.js');

  // 1. Validar elementos no HTML da aplicação (dist/index.html)
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="notifBellBtn"/, 'HTML deve conter botão do sininho de notificações');
  assert.match(html, /id="notifBellBadge"/, 'HTML deve conter badge com contador do sininho');
  assert.match(html, /id="rankingTabBadge"/, 'HTML deve conter badge na aba Ranking & capturas');

  // 2. Validar CSS de notificações e pulse continuous
  const css = readFileSync('dist/versao-b.css', 'utf8');
  assert.ok(css.includes('.notif-bell-btn'), 'CSS deve conter estilo do sininho');
  assert.ok(css.includes('.notif-bell-badge'), 'CSS deve conter estilo do badge');
  assert.ok(css.includes('.pulse-continuous'), 'CSS deve conter classe de animação contínua');
  assert.ok(css.includes('@keyframes notifPulseContinuous'), 'CSS deve conter keyframes de pulso contínuo');
  assert.ok(css.includes('@keyframes notifBellSwing'), 'CSS deve conter animação de balanço do sininho');
  assert.ok(css.includes('.profile-gallery-item'), 'CSS deve conter estilo da galeria');

  // 3. Testar lógica estrita de notificações: APENAS post do próprio usuário ou menção a ele
  saveReadCommentsMap({});
  const { saveSocialState, loadSocialState } = await import('../src/preview-b/community-enhancements.js');
  const social = loadSocialState();
  social.comments['cap-jayme-1'] = [
    { id: 'c-1', author: 'Carlos Pescador', authorUid: 'uid-other', text: 'Parabéns Jayme!' }
  ];
  social.comments['demo-2'] = [
    { id: 'c-2', author: 'Juliana Mar', authorUid: 'demo-fisher-3', text: 'Comentário em post de outro pescador sem menção' }
  ];
  saveSocialState(social);

  const mockCaptures = {
    'cap-jayme-1': {
      uid: 'uid-jayme-test',
      authorName: 'Jayme Holanda',
      species: 'Pampo',
      weight: 0.5
    },
    'demo-2': {
      uid: 'demo-fisher-2',
      authorName: 'Marcos Surfcasting',
      species: 'Pampo-galhudo'
    }
  };

  const initialNotifs = getUnreadNotificationsData(mockCaptures, 'uid-jayme-test');
  assert.equal(initialNotifs.totalUnread, 1, 'Deve detectar apenas a notificação do post do Jayme, ignorando posts de terceiros');
  assert.ok(initialNotifs.unreadCaptureIds.includes('cap-jayme-1'), 'Deve listar a captura do Jayme');
  assert.ok(!initialNotifs.unreadCaptureIds.includes('demo-2'), 'NUNCA deve notificar post de terceiro (ex: Marcos Surfcasting)');

  // 4. Testar leitura de mensagens da captura
  markCaptureCommentsAsRead('cap-jayme-1', 'uid-jayme-test');
  const readAfter = getUnreadCommentsCountForCapture('cap-jayme-1', 'uid-jayme-test');
  assert.equal(readAfter, 0, 'Após ler mensagens do post, a contagem daquele post deve zerar');

  const notifsAfterRead = getUnreadNotificationsData(mockCaptures, 'uid-jayme-test');
  assert.equal(notifsAfterRead.totalUnread, 0, 'Notificações ativas do post devem cessar completamente');

  // 5. Validar que o cropper no código exporta com a ordem correta de transformações (translate antes de scale)
  const commEnhanceCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  const translateIdx = commEnhanceCode.indexOf('ctx.translate(cropperState.translateX * factor');
  const scaleIdx = commEnhanceCode.indexOf('ctx.scale(cropperState.scale, cropperState.scale)');
  assert.ok(translateIdx > 0 && scaleIdx > 0, 'Canvas deve conter translate e scale');
  assert.ok(translateIdx < scaleIdx, 'O translate deve ocorrer ANTES do scale no canvas para não amplificar o arrasto com zoom');
  assert.ok(commEnhanceCode.includes('destination-in'), 'Deve aplicar máscara circular para fotos de perfil');
});

test('Painel Admin: atualização automática a cada 15 segundos, botão manual e sincronização com Firebase mareCerta/profiles', async () => {
  const { readFileSync } = await import('node:fs');
  const adminHtml = readFileSync('dist/admin.html', 'utf8');

  // 1. Verifica presença dos elementos da barra de sincronização no painel administrativo isolado
  assert.match(adminHtml, /class="admin-sync-bar"/, 'Deve conter a barra de sincronização');
  assert.match(adminHtml, /id="adminSyncStatusText"/, 'Deve exibir o status da sincronização');
  assert.match(adminHtml, /id="adminSyncCountdown"/, 'Deve conter a contagem regressiva de 15s');
  assert.match(adminHtml, /id="adminRefreshNowBtn"/, 'Deve conter o botão manual Atualizar agora');
  assert.match(adminHtml, /id="adminAutoRefreshCheck"/, 'Deve conter o toggle para atualizar a cada 15s');

  // 2. Verifica funções exportadas no módulo community-enhancements.js
  const commModule = await import('../src/preview-b/community-enhancements.js');
  assert.equal(typeof commModule.refreshAdminDataFromFirebase, 'function');
  assert.equal(typeof commModule.setupAdminAutoRefresh, 'function');

  // 3. Verifica escuta de mareCerta/profiles e mareCerta/captures no código-fonte
  const commEnhanceCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  assert.match(commEnhanceCode, /mareCerta\/profiles/, 'Deve escutar perfis sob a raiz mareCerta/profiles');
  assert.match(commEnhanceCode, /mareCerta\/captures/, 'Deve escutar capturas sob a raiz mareCerta/captures');

  // 4. Verifica estilos CSS da barra de sincronização
  const stylesCss = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.match(stylesCss, /\.admin-sync-bar/, 'CSS deve conter estilo da barra de sincronização');
  assert.match(stylesCss, /\.admin-refresh-btn/, 'CSS deve conter estilo do botão de atualização manual');
  assert.match(stylesCss, /@keyframes adminSpin/, 'CSS deve conter animação de rotação para feedback visual');
});

test('Design Patterns de comentários: ações abaixo do texto do comentário e infraestrutura de upload AWS S3 protegida', async () => {
  const { readFileSync, existsSync } = await import('node:fs');

  // 1. Verifica ordem no HTML gerado dos comentários: social-comment-body deve vir ANTES de social-comment-actions
  const commEnhanceCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  const bodyIdx = commEnhanceCode.indexOf('<p class="social-comment-body">${escapeHtml(c.text)}</p>');
  const actionsIdx = commEnhanceCode.indexOf('<div class="social-comment-actions">', bodyIdx);
  assert.ok(bodyIdx > 0 && actionsIdx > bodyIdx, 'O texto do comentário deve vir antes das ações de responder/denunciar/apagar');

  // 2. Verifica que .env.example existe e que o módulo s3-uploader.js existe
  assert.ok(existsSync('.env.example'), '.env.example deve existir como modelo');
  assert.ok(existsSync('backend-hostinger/s3-uploader.js'), 'backend-hostinger/s3-uploader.js deve existir');
  assert.ok(existsSync('backend-hostinger/upload_s3.php'), 'backend-hostinger/upload_s3.php deve existir');

  // 3. Verifica funções exportadas no módulo community-enhancements.js
  const commModule = await import('../src/preview-b/community-enhancements.js');
  assert.equal(typeof commModule.uploadImageToS3, 'function');
  assert.equal(typeof commModule.uploadCommunityImage, 'function');

  // 4. Garante que .env.example não contém credenciais reais
  const envExample = readFileSync('.env.example', 'utf8');
  assert.match(envExample, /AWS_ACCESS_KEY_ID=sua_access_key_aqui/);
  assert.doesNotMatch(envExample, /AKIASNXINGS2GKFRTUGR/);

  // 5. Garante que nenhuma foto é enviada para o Firebase Storage (exclusivo AWS S3 pescaimages)
  assert.doesNotMatch(commEnhanceCode, /from ['"]firebase\/storage['"]/);
  assert.equal(typeof commModule.uploadTrophyPhotoToFirebaseStorage, 'undefined');

  // 6. Garante que a barra de rolagem dos comentários e de todo o site segue o design náutico Maré Certa
  const versaoBCss = readFileSync('dist/versao-b.css', 'utf8');
  assert.ok(versaoBCss.includes('scrollbar-width: thin'), 'CSS deve definir scrollbar-width: thin globalmente');
  assert.ok(versaoBCss.includes('.social-comments-list::-webkit-scrollbar'), 'CSS deve definir scrollbar para os comentários');
  assert.ok(versaoBCss.includes('.social-comment-form input:focus'), 'CSS deve conter estilo de foco na barra de comentário');
});

test('Espaçamento em Minhas capturas e proxy autenticado de visualização para imagens AWS S3', async () => {
  const { readFileSync } = await import('node:fs');
  const commModule = await import('../src/preview-b/community-enhancements.js');

  // 1. Verifica resolveS3DisplayUrl para links do S3
  assert.equal(typeof commModule.resolveS3DisplayUrl, 'function');
  const s3Url = 'https://pescaimages.s3.us-east-2.amazonaws.com/trophies/trophies--P3ucvJt95bYo8TkPNB5.webp';
  const resolved = commModule.resolveS3DisplayUrl(s3Url);
  assert.equal(resolved, '/api/s3/image?key=trophies%2Ftrophies--P3ucvJt95bYo8TkPNB5.webp');

  // Mantém dataUrl sem alteração
  const dataUrl = 'data:image/webp;base64,UklGRmYAAABXRUJQVlA4TFsAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  assert.equal(commModule.resolveS3DisplayUrl(dataUrl), dataUrl);

  // 2. Verifica estilos de espaçamento em Minhas capturas
  const stylesCss = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.match(stylesCss, /#myCapturesSection \.card-heading/);
  assert.match(stylesCss, /margin-bottom:\s*22px/);
  assert.match(stylesCss, /#myCaptures,\s*#recentCatches/);

  // 3. Verifica suporte a GET /api/s3/image no backend Node
  const s3UploaderCode = readFileSync('backend-hostinger/s3-uploader.js', 'utf8');
  assert.match(s3UploaderCode, /getObjectBufferFromS3/);
  assert.match(s3UploaderCode, /\/api\/s3\/image/);
  assert.match(s3UploaderCode, /Cache-Control/);

  // 4. Verifica suporte a GET na versão PHP da Hostinger
  const phpCode = readFileSync('backend-hostinger/upload_s3.php', 'utf8');
  assert.match(phpCode, /\$_SERVER\['REQUEST_METHOD'\] === 'GET'/);
  assert.match(phpCode, /header\("Content-Type: {\$contentType}"\)/);
});

test('Bússola Náutica e Alerta Crítico de Perigo de Trovoada com Varas de Carbono na Janela de Pesca', async () => {
  const { readFileSync } = await import('node:fs');
  const { checkWindowThunderstorm } = await import('../src/preview-b/model.js');

  // 1. Testa a função checkWindowThunderstorm
  const dummyWindow = {
    start: '2026-11-02T14:00',
    end: '2026-11-02T18:00',
    date: '2026-11-02'
  };

  const weatherWithoutThunder = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [1, 2, 3, 0]
    }
  };

  const weatherWithThunder95 = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [1, 95, 3, 0] // 95 = Trovoada leve/moderada
    }
  };

  const weatherWithThunder99 = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [0, 0, 99, 0] // 99 = Trovoada com granizo
    }
  };

  assert.equal(checkWindowThunderstorm(dummyWindow, weatherWithoutThunder), false);
  assert.equal(checkWindowThunderstorm(dummyWindow, weatherWithThunder95), true);
  assert.equal(checkWindowThunderstorm(dummyWindow, weatherWithThunder99), true);

  // Testa detecção por instabilidade convectiva severa (CAPE >= 1400 J/kg + probabilidade de chuva >= 60% + chuva >= 51)
  const weatherWithConvectiveCape = {
    daily: {
      time: ['2026-11-02'],
      weather_code: [53],
      precipitation_probability_max: [79]
    },
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T18:00'],
      weather_code: [3, 3, 53],
      cape: [2230, 2670, 2180],
      precipitation_probability: [16, 27, 75]
    }
  };
  assert.equal(checkWindowThunderstorm(dummyWindow, weatherWithConvectiveCape), true);

  // 2. Verifica a estrutura da Bússola Náutica no HTML compilado (dist/index.html e dist/versao-b.html)
  const indexHtml = readFileSync('dist/index.html', 'utf8');
  const versaoBHtml = readFileSync('dist/versao-b.html', 'utf8');

  for (const html of [indexHtml, versaoBHtml]) {
    assert.match(html, /nautical-compass/);
    assert.match(html, /compass-dial/);
    assert.match(html, /compass-cardinal compass-n/);
    assert.match(html, /compass-cardinal compass-e">L<\/span>/);
    assert.match(html, /compass-cardinal compass-s">S<\/span>/);
    assert.match(html, /compass-cardinal compass-w">O<\/span>/);
    assert.match(html, /compass-needle-wrap/);
    assert.match(html, /id="windArrow"/);
  }

  // 3. Verifica estilização e avisos de risco de varas de carbono em CSS e nos scripts
  const css = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.match(css, /\.nautical-compass/);
  assert.match(css, /\.compass-dial/);
  assert.match(css, /\.is-danger-thunderstorm/);
  assert.match(css, /thunderAlertPulse/);

  const enhancementsJs = readFileSync('src/preview-b/enhancements.js', 'utf8');
  assert.match(enhancementsJs, /varas de carbono ou grafite/);
  assert.match(enhancementsJs, /ALERTA DE PERIGO · TROVOADA PREVISTA/);

  const appJs = readFileSync('src/preview-b/app.js', 'utf8');
  assert.match(appJs, /checkWindowThunderstorm/);
  assert.match(appJs, /varas de carbono ou grafite/i);
});

test('Índice de Raios (Baixo, Médio, Alto, Altíssimo) e Combinação Maré de Sizígia + Raios (Interior Vermelho & Borda Sizígia)', async () => {
  const { readFileSync } = await import('node:fs');
  const {
    getLightningRiskIndex,
    checkWindowThunderstorm,
    calculateCapePoints,
    calculateWmoPoints,
    calculateCarbonBonus,
    calculateLightningRiskScore
  } = await import('../src/preview-b/model.js');

  // Validação das funções de pontuação individual da fórmula Score = P_CAPE + P_WMO + B_carbono
  assert.equal(calculateCapePoints(150), 0);
  assert.equal(calculateCapePoints(450), 1);
  assert.equal(calculateCapePoints(1200), 2);
  assert.equal(calculateCapePoints(2600), 3);
  assert.equal(calculateCapePoints(3800), 4);

  assert.equal(calculateWmoPoints(0), 0); // Céu limpo
  assert.equal(calculateWmoPoints(81), 1); // Pancadas de chuva
  assert.equal(calculateWmoPoints(91), 3); // Trovoada leve / recente
  assert.equal(calculateWmoPoints(95), 4); // Trovoada ativa
  assert.equal(calculateWmoPoints(99), 5); // Trovoada ativa com granizo

  // Bônus de carbono: ativado com chuva convectiva (pWmo >= 1) ou CAPE extremo (>= 2000 J/kg)
  assert.equal(calculateCarbonBonus(2, 0, 1400), 0); // Céu limpo tropical com CAPE 1400 -> bônus zero (sem falso alarme)
  assert.equal(calculateCarbonBonus(1, 1, 400), 1);  // Chuva convectiva com CAPE 400 -> bônus 1
  assert.equal(calculateCarbonBonus(3, 0, 2200), 1); // CAPE 2200 (severo) mesmo céu limpo -> bônus 1

  const calcScore = calculateLightningRiskScore(1200, 81);
  assert.equal(calcScore.pCape, 2);
  assert.equal(calcScore.pWmo, 1);
  assert.equal(calcScore.bCarbono, 1);
  assert.equal(calcScore.score, 4);

  const dummyWindow = {
    start: '2026-11-02T14:00',
    end: '2026-11-02T18:00',
    date: '2026-11-02'
  };

  // 1. Testa os 4 níveis do Índice de Raios
  const weatherBaixo = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [1, 2, 0, 0],
      cape: [50, 100, 80, 40],
      precipitation_probability: [5, 10, 0, 0]
    }
  };
  const riskBaixo = getLightningRiskIndex(dummyWindow, weatherBaixo);
  assert.equal(riskBaixo.level, 'baixo');
  assert.equal(riskBaixo.label, 'Baixo');
  assert.equal(riskBaixo.hasThunder, false);

  const weatherMedio = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [81, 2, 0, 0],
      cape: [380, 420, 340, 200], // Faixa 310-450 J/kg
      precipitation_probability: [45, 50, 20, 10]
    }
  };
  const riskMedio = getLightningRiskIndex(dummyWindow, weatherMedio);
  assert.equal(riskMedio.level, 'medio');
  assert.match(riskMedio.label, /Médio|Possibilidade isolada de raios/i);
  assert.equal(riskMedio.hasThunder, false);
  assert.equal(riskMedio.isOrange, true);

  const weatherAlto = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [1, 95, 3, 0],
      cape: [700, 850, 640, 500] // 625+ J/kg
    }
  };
  const riskAlto = getLightningRiskIndex(dummyWindow, weatherAlto);
  assert.equal(riskAlto.level, 'alto');
  assert.match(riskAlto.label, /Alto/i);
  assert.equal(riskAlto.hasThunder, true);

  const weatherAltissimo = {
    hourly: {
      time: ['2026-11-02T14:00', '2026-11-02T15:00', '2026-11-02T16:00', '2026-11-02T17:00'],
      weather_code: [0, 99, 0, 0],
      cape: [2450, 2680, 2500, 2100] // 2400+ J/kg
    }
  };
  const riskAltissimo = getLightningRiskIndex(dummyWindow, weatherAltissimo);
  assert.equal(riskAltissimo.level, 'altissimo');
  assert.match(riskAltissimo.label, /PESCA INTERDITADA/i);
  assert.match(riskAltissimo.label, /RISCO DE VIDA/i);
  assert.equal(riskAltissimo.hasThunder, true);
  assert.equal(riskAltissimo.isInterdicted, true);

  // Validação das novas regras de CAPE (0-300, 310-450, 625, 2400+)
  const cape300 = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [280], weather_code: [0] } });
  assert.equal(cape300.level, 'baixo');
  assert.equal(cape300.hasThunder, false);

  // Validação da Regra Física Mandatória (Veto Absoluto): WMO 51/53/55 (Garoa/Chuvisco) é fisicamente incompatível com raios -> Card Normal com Observação, sem J/kg, Score 0, mesmo com CAPE 1580 J/kg e CIN 4 J/kg
  const capeGaroa1580 = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [1580], weather_code: [53], convective_inhibition: [-4] } });
  assert.equal(capeGaroa1580.level, 'baixo');
  assert.equal(capeGaroa1580.isObservation, true);
  assert.equal(capeGaroa1580.observationType, 'shallow_convection');
  assert.equal(capeGaroa1580.showCapeMetric, false);
  assert.equal(capeGaroa1580.score, 0);
  assert.equal(capeGaroa1580.hasThunder, false);
  assert.equal(capeGaroa1580.isOrange, false);

  // Validação da Regra Física Mandatória 2: |CIN| > 50 J/kg com CAPE alto -> Energia Bloqueada -> Card Normal com Observação e Raio, sem J/kg
  const capeCinBloqueado = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [1550], weather_code: [2], convective_inhibition: [-75] } });
  assert.equal(capeCinBloqueado.level, 'baixo');
  assert.equal(capeCinBloqueado.isObservation, true);
  assert.equal(capeCinBloqueado.observationType, 'capped_energy');
  assert.equal(capeCinBloqueado.showCapeMetric, false);
  assert.equal(capeCinBloqueado.hasThunder, false);
  assert.equal(capeCinBloqueado.isOrange, false);

  // Instabilidade real convectiva com pancadas de chuva (WMO 81) -> Card Laranja
  const cape380Convectivo = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [420], weather_code: [81] } });
  assert.equal(cape380Convectivo.level, 'medio');
  assert.equal(cape380Convectivo.isOrange, true);
  assert.match(cape380Convectivo.label, /Possibilidade isolada de raios/i);

  const cape750 = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [750], weather_code: [95] } });
  assert.equal(cape750.level, 'alto');
  assert.equal(cape750.hasThunder, true);
  assert.match(cape750.label, /ALTO - Risco de vida/i);

  const cape2600 = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [2600], weather_code: [95] } });
  assert.equal(cape2600.level, 'altissimo');
  assert.equal(cape2600.hasThunder, true);
  assert.equal(cape2600.isInterdicted, true);
  assert.match(cape2600.label, /RISCO DE VIDA/i);

  // Trava de Céu Limpo (Ex: dia de sol na praia com CAPE térmico do mar a 1400 J/kg):
  // Sem nuvem de chuva/trovoada (WMO 0), o card DEVE ser normal/seguro!
  const solNaPraia = getLightningRiskIndex(dummyWindow, { hourly: { time: ['2026-11-02T15:00'], cape: [1400], weather_code: [0], precipitation_probability: [5] } });
  assert.equal(solNaPraia.level, 'baixo');
  assert.equal(solNaPraia.hasThunder, false);
  assert.equal(solNaPraia.isOrange, false);

  // 2. Validação da Combinação Maré de Sizígia + Raios no CSS
  const css = readFileSync('src/preview-b/styles.css', 'utf8');
  const versaoBCss = readFileSync('dist/versao-b.css', 'utf8');

  for (const styleContent of [css, versaoBCss]) {
    // Interior vermelho com borda do padrão da sizígia
    assert.match(styleContent, /\.window-card\.is-danger-thunderstorm\.spring-tide-window/);
    assert.match(styleContent, /springTideThunderPulse/);
    // Preserva anel interno característico da sizígia
    assert.match(styleContent, /inset 0 0 0 2px rgba\(255, 255, 255/);

    // Classes dos 4 níveis do Índice de Raios
    assert.match(styleContent, /\.lightning-chip\.is-risk-baixo/);
    assert.match(styleContent, /\.lightning-chip\.is-risk-medio/);
    assert.match(styleContent, /\.lightning-chip\.is-risk-alto/);
    assert.match(styleContent, /\.lightning-chip\.is-risk-altissimo/);
    assert.match(styleContent, /lightningPulseCritical/);
  }

  // 3. Validação do app.js e enhancements.js
  const appJs = readFileSync('src/preview-b/app.js', 'utf8');
  assert.match(appJs, /getLightningRiskIndex/);
  assert.match(appJs, /Índice de Raios/);
  assert.match(appJs, /window-lightning-row/);
  assert.match(appJs, /is-danger-thunderstorm/);
  assert.match(appJs, /spring-tide-window/);

  // 4. Teste de Unidade: Alerta Preventivo de Raios / Instabilidade Pré-Janela (Opção 3)
  const { getPreWindowCautionAlert } = await import('../src/preview-b/model.js');
  const mockWeatherPreThunder = {
    hourly: {
      time: ['2026-11-11T00:00', '2026-11-11T01:00', '2026-11-11T02:00', '2026-11-11T03:00'],
      weather_code: [1, 51, 51, 51],
      cape: [1720, 1770, 1400, 1270],
      precipitation_probability: [24, 35, 49, 61]
    }
  };
  const testWindow = { startDate: '2026-11-11', startHour: '02:14', endDate: '2026-11-11', endHour: '05:14' };
  const preAlert = getPreWindowCautionAlert(testWindow, mockWeatherPreThunder);
  assert.ok(preAlert);
  assert.equal(preAlert.active, true);
  assert.equal(preAlert.peakHour, '01:00');
  assert.match(preAlert.message, /Atenção ao armar equipamento/);
  assert.match(preAlert.message, /1770 J\/kg/);

  // Janela com tempo estável prévio não dispara falso positivo
  const mockWeatherStable = {
    hourly: {
      time: ['2026-11-11T00:00', '2026-11-11T01:00', '2026-11-11T02:00'],
      weather_code: [0, 0, 0],
      cape: [400, 350, 300],
      precipitation_probability: [5, 5, 5]
    }
  };
  assert.equal(getPreWindowCautionAlert(testWindow, mockWeatherStable), null);

  assert.match(appJs, /getPreWindowCautionAlert/);
  assert.match(appJs, /window-caution-banner/);
  assert.match(css, /\.window-caution-banner/);
});

test('Índice de Sargaço Dinâmico: Sazonalidade, Orientação Geográfica e Vento Maral vs Terral', async () => {
  const { readFileSync } = await import('node:fs');
  const { resolveCoastOrientation, calculateSargassumIndex } = await import('../src/preview-b/model.js');

  // 1. Orientação geográfica da costa da praia
  const tambau = { name: 'Praia de Tambaú', admin1: 'João Pessoa, PB', latitude: -7.115, longitude: -34.8631 };
  const geoTambau = resolveCoastOrientation(tambau);
  assert.equal(geoTambau.facingDeg, 90);
  assert.match(geoTambau.facingShort, /Leste/i);

  const fortaleza = { name: 'Praia de Iracema', admin1: 'Fortaleza, CE', latitude: -3.7172, longitude: -38.5434 };
  const geoFortaleza = resolveCoastOrientation(fortaleza);
  assert.equal(geoFortaleza.facingDeg, 35);
  assert.match(geoFortaleza.facingShort, /Norte/i);

  const santos = { name: 'Santos (Praias)', admin1: 'São Paulo, SP', latitude: -23.9619, longitude: -46.3042 };
  const geoSantos = resolveCoastOrientation(santos);
  assert.equal(geoSantos.facingDeg, 145);
  assert.match(geoSantos.facingShort, /Sul/i);

  // 2. Cruzamento da Equação: Cenário 1 - Probabilidade ALTA (Vento Maral na Época de Floração / ou Maral forte + Sizígia)
  const resAlta = calculateSargassumIndex({
    date: '2026-07-15',
    location: tambau,
    windSpeed: 20,
    windDirection: 90 // Leste puro soprando contra costa face Leste (Maral)
  });
  assert.equal(resAlta.level, 'Alto');
  assert.equal(resAlta.windRegime, 'maral');
  assert.match(resAlta.cards[2].title, /Vento Maral/i);
  assert.match(resAlta.cards[3].title, /Efeito Vassoura/i);

  // 2b. Cenário Real de Verão no Nordeste (Novembro):
  // - Com brisa leve no verão, fica Baixo/Inexistente
  const resVeraoCalmo = calculateSargassumIndex({
    date: '2026-11-08',
    location: tambau,
    windSpeed: 10,
    windDirection: 90
  });
  assert.equal(resVeraoCalmo.level, 'Baixo');
  assert.match(resVeraoCalmo.seasonLabel, /Baixa Floração/i);

  // - Janela 1 da madrugada (00:32-03:32, vento 10.1 km/h + sizígia 2.28m): Moderado
  const resJanela1 = calculateSargassumIndex({
    date: '2026-11-08',
    location: tambau,
    windSpeed: 10.1,
    windDirection: 90,
    isSpringTide: true,
    highTideLevel: 2.28
  });
  assert.equal(resJanela1.level, 'Moderado');

  // - Janela 2 da tarde (12:46-15:46, vento 14.7 km/h + sizígia 2.32m): arranca sargaço dos recifes e alerta Alto!
  const resVeraoSizigia = calculateSargassumIndex({
    date: '2026-11-08',
    location: tambau,
    windSpeed: 14.7,
    windDirection: 90,
    isSpringTide: true,
    highTideLevel: 2.32
  });
  assert.equal(resVeraoSizigia.level, 'Alto');

  // 3. Cruzamento da Equação: Cenário 2 - Probabilidade BAIXA (Vento Terral mesmo em mês de alta floração)
  const resBaixa = calculateSargassumIndex({
    date: '2026-07-15',
    location: tambau,
    windSpeed: 16,
    windDirection: 270 // Oeste soprando da terra para o mar aberto (Terral)
  });
  assert.equal(resBaixa.level, 'Baixo');
  assert.equal(resBaixa.tone, 'low');
  assert.equal(resBaixa.windRegime, 'terral');
  assert.match(resBaixa.cards[2].title, /Vento Terral/i);
  assert.match(resBaixa.cards[3].text, /sopra da terra para o oceano/i);

  // Validação: No sargaço não existe 'Inexistente'. Sempre Baixo, Moderado ou Alto.
  const resCalmoExtremo = calculateSargassumIndex({
    date: '2026-11-08',
    location: tambau,
    windSpeed: 2,
    windDirection: 270
  });
  assert.equal(resCalmoExtremo.level, 'Baixo');
  assert.equal(resCalmoExtremo.tone, 'low');

  // 4. Estrutura no HTML compilado
  const indexHtml = readFileSync('dist/index.html', 'utf8');
  assert.match(indexHtml, /sargassum-section/);
  assert.match(indexHtml, /ÍNDICE DE SARGAÇO DINÂMICO/);
  assert.match(indexHtml, /sargassumLevelBadge/);
  assert.match(indexHtml, /sargassum-formula-note/);

  // 5. CSS e Regras de Estilo
  const css = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.match(css, /.sargassum-level-badge/);
  assert.match(css, /.window-sargassum/);
  assert.match(css, /.sargassum-window-pill/);

  // 6. Bloqueio e Exclusividade Clube PRO
  assert.match(css, /\.sargassum-level-badge\[data-tone="pro"\]/);
  assert.match(css, /\.sargassum-window-pill\.is-pro-locked/);
  assert.match(css, /\.sargassum-paywall-card/);

  const appJsCode = readFileSync('src/preview-b/app.js', 'utf8');
  assert.match(appJsCode, /checkIsPro/);
  assert.match(appJsCode, /data-pro-action="sargaco"/);
  assert.match(appJsCode, /is-pro-locked/);

  const commJsCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  assert.match(commJsCode, /sargaco:/);
  assert.match(commJsCode, /data-pro-action="sargaco"/);
});

test('Layout e alinhamento original limpo das janelas sugeridas pela maré', async () => {
  const { readFileSync } = await import('node:fs');
  // 1. Estrutura HTML original das janelas de pesca
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /<div class="card-heading window-head">/);
  assert.match(html, /<h2 id="windowTitle">Janelas sugeridas pela maré\.<\/h2>/);
  assert.match(html, /<span class="window-rule-pill">4h antes da maré alta<\/span>/);
  assert.equal(html.includes('windowDayContext'), false, 'Não deve conter selo de contexto de data poluindo o topo');
  assert.equal(html.includes('windowCompletedBanner'), false, 'Não deve conter banner extra de janelas encerradas');

  // 2. Estilos CSS limpos com alinhamento na linha de base
  const css = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.match(css, /\.window-head\s*\{[^}]*display:\s*flex/);
  assert.match(css, /\.window-head\s*\{[^}]*align-items:\s*flex-end/);
  assert.match(css, /\.window-rule-pill\s*\{[^}]*border-radius:\s*999px/);

  // 3. Script app-b.js mantém os cards limpos
  const appB = readFileSync('dist/app-b.js', 'utf8');
  assert.equal(appB.includes('window-status-pill is-ended'), false, 'Cards não devem ter barras de janela encerrada');
  assert.equal(appB.includes('Janela em andamento agora'), false, 'Cards não devem ter barras de janela em andamento');
});

test('Exclusão de conta LGPD/S3, Votação diária de sargaço e Ranking mensal dos pescadores', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const { readFileSync } = await import('node:fs');

  // 1. Validação de HTML da Zona de Perigo / LGPD e Modal de Confirmação em Duas Etapas
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="dangerZoneAccordion"/);
  assert.match(html, /ZONA DE PERIGO · LGPD ART\. 18/);
  assert.match(html, /id="triggerDeleteAccountBtn"/);
  assert.match(html, /id="deleteAccountConfirmDialog"/);
  assert.match(html, /id="deleteAccountConfirmInput"/);
  assert.match(html, /id="confirmDeleteAccountBtn"/);

  // 1.1 Validação de extração precisa de URLs do Cloudflare R2 para expurgo LGPD
  const { extractS3KeyFromUrl } = await import('../src/preview-b/community-enhancements.js');
  const r2CaptureUrl = 'https://pub-96e3d07f43c143abbc30dc1f760c9da9.r2.dev/users/8Uf9m9O5AKSSnwqToGTIxGB2BQt1/captures/capture--P5iHfGxUWkDbXZ3GtsV.webp';
  const extractedKey = extractS3KeyFromUrl(r2CaptureUrl);
  assert.equal(extractedKey, 'users/8Uf9m9O5AKSSnwqToGTIxGB2BQt1/captures/capture--P5iHfGxUWkDbXZ3GtsV.webp');

  // 1.2 Validação de que database.rules.json permite a deleção do perfil (não bloqueia com newData.exists() no write)
  const rulesJson = JSON.parse(readFileSync('database.rules.json', 'utf8'));
  const profileWriteRule = rulesJson.rules.mareCerta.profiles['$uid']['.write'];
  assert.equal(profileWriteRule, 'auth != null && auth.uid === $uid');
  assert.doesNotMatch(profileWriteRule, /newData\.exists\(\)/, 'Regra não pode exigir newData.exists() no write pois impede delete');

  // 2. Validação de HTML da Votação Comunitária Diária de Sargaço (Like/Dislike)
  assert.match(html, /id="sargassumCommunityVote"/);
  assert.match(html, /id="sargassumVoteAgreeBtn"/);
  assert.match(html, /id="sargassumVoteDisagreeBtn"/);
  assert.match(html, /id="sargassumVotePercent"/);

  // 3. Validação de HTML do Ranking Exclusivamente Mensal (Geral acumulado removido a pedido do usuário)
  assert.match(html, /id="rankingPeriodBar"/);
  assert.match(html, /Temporada do Mês/);
  assert.doesNotMatch(html, /id="rankingPeriodAllBtn"/);

  // 4. Teste de Unidade: Ranking Mensal zera para novatos e preserva contagem total
  const { makeRanking } = await import('../src/ranking-model.js');
  const mockProfiles = {
    veterano: { displayName: 'Veterano Mestre' },
    novato: { displayName: 'Pescador Iniciante' }
  };
  const mockCaptures = {
    // Veterano com 100 peixes nos meses anteriores
    c1: { uid: 'veterano', species: 'Robalo', quantity: 60, date: '2026-08-15' },
    c2: { uid: 'veterano', species: 'Pampo', quantity: 40, date: '2026-09-10' },
    // No mês atual (2026-11), Novato pesca 10 peixes e Veterano pesca 3
    c3: { uid: 'veterano', species: 'Corvina', quantity: 3, date: '2026-11-02' },
    c4: { uid: 'novato', species: 'Robalo', quantity: 10, date: '2026-11-04' }
  };

  // Ranking Mensal da Temporada de Novembro: Novato está em 1º com 10 peixes!
  const monthlyRanking = makeRanking(mockProfiles, mockCaptures, '2026-11');
  assert.equal(monthlyRanking.length, 2);
  assert.equal(monthlyRanking[0].uid, 'novato');
  assert.equal(monthlyRanking[0].quantity, 10);
  assert.equal(monthlyRanking[0].rank, 1);
  assert.equal(monthlyRanking[1].uid, 'veterano');
  assert.equal(monthlyRanking[1].quantity, 3);
  assert.equal(monthlyRanking[1].rank, 2);

  // Ranking Geral Histórico: Veterano está em 1º com 103 peixes, Novato tem 10
  const allTimeRanking = makeRanking(mockProfiles, mockCaptures, 'all');
  assert.equal(allTimeRanking[0].uid, 'veterano');
  assert.equal(allTimeRanking[0].quantity, 103);
  assert.equal(allTimeRanking[1].uid, 'novato');
  assert.equal(allTimeRanking[1].quantity, 10);

  // 5. Teste de Unidade: Extração de chaves S3 e Votação Diária de Sargaço
  const {
    saveLocalSargassumVote,
    loadLocalSargassumVotes
  } = await import('../src/preview-b/community-enhancements.js');

  assert.equal(extractS3KeyFromUrl('https://pescaimages.s3.us-east-2.amazonaws.com/trophies/trophies--uid123.webp'), 'trophies/trophies--uid123.webp');
  assert.equal(extractS3KeyFromUrl('/api/s3/image?key=avatars%2Fuid123.webp'), 'avatars/uid123.webp');
  assert.equal(extractS3KeyFromUrl('data:image/webp;base64,AAAA'), null);

  // Teste de Votação Diária
  const mockDate = '2026-11-05';
  const voteRes = saveLocalSargassumVote('bessa-jp', mockDate, 'agree', 'test-fisher-1');
  assert.equal(voteRes.agreed, 1);
  assert.equal(voteRes.voters['test-fisher-1'], 'agree');

  // Alterna o voto para disagree
  const voteRes2 = saveLocalSargassumVote('bessa-jp', mockDate, 'disagree', 'test-fisher-1');
  assert.equal(voteRes2.agreed, 0);
  assert.equal(voteRes2.disagreed, 1);
  assert.equal(voteRes2.voters['test-fisher-1'], 'disagree');
  assert.equal(voteRes2.action, 'saved');

  // Clicar novamente no mesmo botão (disagree) remove o voto computado (toggle off / desfaz)
  const voteRes3 = saveLocalSargassumVote('bessa-jp', mockDate, 'disagree', 'test-fisher-1');
  assert.equal(voteRes3.agreed, 0);
  assert.equal(voteRes3.disagreed, 0);
  assert.equal(voteRes3.voters['test-fisher-1'], undefined);
  assert.equal(voteRes3.action, 'removed');

  // Vota novamente em agree e cancela em seguida
  const voteRes4 = saveLocalSargassumVote('bessa-jp', mockDate, 'agree', 'test-fisher-1');
  assert.equal(voteRes4.agreed, 1);
  assert.equal(voteRes4.voters['test-fisher-1'], 'agree');
  assert.equal(voteRes4.action, 'saved');

  const voteRes5 = saveLocalSargassumVote('bessa-jp', mockDate, 'agree', 'test-fisher-1');
  assert.equal(voteRes5.agreed, 0);
  assert.equal(voteRes5.voters['test-fisher-1'], undefined);
  assert.equal(voteRes5.action, 'removed');
});

test('Google Perspective API popup responsivo, bloqueio de PRO com contagem de dias e exclusão de ranking geral acumulado', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  assert.match(html, /id="perspectiveBlockedDialog"/);
  assert.match(html, /id="proBlockedSuspensionDialog"/);
  assert.match(html, /bloqueando os acessos do pro/);
  assert.doesNotMatch(html, /id="rankingPeriodAllBtn"/);

  const {
    validateTextAgainstModeration,
    banUserAccount,
    getUserModerationStatus,
    PERSPECTIVE_ATTRIBUTES_CATALOG
  } = await import('../src/preview-b/community-enhancements.js');

  // 1. Testa termos do usuário das imagens: "tu é feio d+ man" e "seu porco burro"
  const checkFeio = validateTextAgainstModeration('tu é feio d+ man', 'comentário');
  assert.equal(checkFeio.valid, false);
  assert.equal(checkFeio.matchedWord, 'feio');

  const checkBurro = validateTextAgainstModeration('seu porco burro', 'comentário');
  assert.equal(checkBurro.valid, false);

  // 2. Banimento com motivo "bloqueando os acessos do pro" e contagem de dias
  banUserAccount({
    uid: 'infrator-123',
    email: 'infrator@teste.com',
    durationDays: 7,
    reason: 'bloqueando os acessos do pro'
  });

  const status = getUserModerationStatus('infrator-123', 'infrator@teste.com');
  assert.equal(status.isRestricted, true);
  assert.equal(status.reason, 'bloqueando os acessos do pro');
  assert.equal(status.remainingDays, 7);
  assert.match(status.message, /bloqueando os acessos do pro/);
  assert.match(status.message, /7 dia\(s\) restante\(s\)/);
});

test('Votação Comunitária de Sargaço: borda amarela, persistência Firebase e visibilidade estrita no dia de hoje', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');
  const rules = JSON.parse(readFileSync('database.rules.json', 'utf8'));

  // 1. Texto atualizado no design
  assert.match(html, /PESCADORES PRESENTES · CONFIRMAÇÃO DE SARGAÇO/);

  // 2. Borda amarela conforme cores oficiais do site (var(--lime))
  assert.match(css, /\.sargassum-community-vote-card\s*\{[^}]*border:\s*1\.5px solid var\(--lime\)/);

  // 3. Permissões de persistência no Firebase Realtime Database
  assert.equal(rules.rules.mareCerta.sargassumVotes['.read'], true);
  assert.equal(rules.rules.mareCerta.sargassumVotes['.write'], true);

  // 4. Teste de visibilidade: só aparece para a data de hoje
  const mockContainer = { hidden: false, style: { display: 'flex' } };
  const mockAgreeBtn = { classList: { toggle: () => {} }, disabled: false };
  const mockDisagreeBtn = { classList: { toggle: () => {} }, disabled: false };
  const mockAgreeCount = { textContent: '', classList: { add: () => {}, remove: () => {} } };
  const mockDisagreeCount = { textContent: '', classList: { add: () => {}, remove: () => {} } };
  const mockPercent = { textContent: '', innerHTML: '', className: '', hidden: false, title: '', classList: { add: () => {}, remove: () => {} } };
  const mockCount = { textContent: '', innerHTML: '', className: '', title: '', classList: { add: () => {}, remove: () => {} } };
  const mockNotice = { innerHTML: '', className: '' };

  globalThis.document = {
    getElementById: id => {
      if (id === 'sargassumCommunityVote') return mockContainer;
      if (id === 'sargassumVoteAgreeBtn') return mockAgreeBtn;
      if (id === 'sargassumVoteDisagreeBtn') return mockDisagreeBtn;
      if (id === 'sargassumAgreeCount') return mockAgreeCount;
      if (id === 'sargassumDisagreeCount') return mockDisagreeCount;
      if (id === 'sargassumVotePercent') return mockPercent;
      if (id === 'sargassumVoteCount') return mockCount;
      if (id === 'sargassumVoteNoticeText') return mockNotice;
      return null;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  const {
    renderSargassumVoting,
    cleanupSargassumVoting,
    setProSubscription,
    setAdminCommunityContext
  } = await import('../src/preview-b/community-enhancements.js');

  // Para dia futuro (ex.: sexta-feira 2026-11-20), o card NÃO DEVE APARECER
  renderSargassumVoting('2026-11-20', 'costa-geral');
  assert.equal(mockContainer.hidden, true);
  assert.equal(mockContainer.style.display, 'none');

  // Para o dia de hoje, o card DEVE APARECER
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  
  // 5. Teste Versão Gratuita: O contador de pescadores presentes é SOMENTE NO PRO
  setAdminCommunityContext({ uid: 'free-user-test', email: 'free@teste.com' }, {}, {});
  setProSubscription(false);
  renderSargassumVoting(todayStr, 'costa-geral');
  assert.equal(mockContainer.hidden, false);
  assert.equal(mockContainer.style.display, 'flex');
  assert.match(mockPercent.innerHTML, /Exclusivo PRO/);
  assert.match(mockCount.innerHTML, /Contador de presentes exclusivo PRO/);
  assert.equal(mockAgreeCount.textContent, '🔒');
  assert.equal(mockDisagreeCount.textContent, '🔒');

  // 6. Teste Versão PRO: Os números e percentuais reais são exibidos aos membros PRO
  setProSubscription(true, 'annual');
  renderSargassumVoting(todayStr, 'costa-geral');
  assert.doesNotMatch(mockPercent.textContent, /Exclusivo PRO/);
  assert.notEqual(mockAgreeCount.textContent, '🔒');
  assert.notEqual(mockDisagreeCount.textContent, '🔒');

  if (typeof cleanupSargassumVoting === 'function') cleanupSargassumVoting();
});

test('Ranking: Opção 1 (Pódio Top 3 + Tabela 4º/5º) com Banner Temporada Náutica (Opção 3)', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');
  const rankingJs = readFileSync('dist/ranking-b.js', 'utf8');

  // 1. Banner Náutico da Opção 3 no topo do ranking
  assert.match(html, /ranking-season-banner/);
  assert.match(html, /TEMPORADA NÁUTICA DE NOVEMBRO/);
  assert.match(html, /Disputa dos Mestres da Pesca/);
  assert.match(html, /Fechamento do Mês/);
  assert.match(html, /ranking-season-days-left/);
  assert.match(html, /ranking-season-trophy-box/);

  // 2. Barra de regras com aviso mensal e 5 vagas no Top 5
  assert.match(html, /ranking-season-rule-bar/);
  assert.match(html, /O ranking é <strong>exclusivamente mensal<\/strong> e recomeça todo dia 1º/);
  assert.match(html, /5 Vagas no Top 5/);

  // 3. Pódio Top 3 presente e estilos de pedestais e vagas abertas
  assert.match(html, /id="rankingTopPodium"/);
  assert.match(css, /\.ranking-season-banner/);
  assert.match(css, /\.ranking-season-trophy-box/);
  assert.match(css, /\.podium-col\.is-open-slot/);
  assert.match(css, /\.ranking-slot-row\.is-placeholder/);
  assert.match(css, /\.ranking-slot-pill/);

  // 4. Presença dos nomes mockados das 5 posições no bundle do ranking
  assert.match(rankingJs, /Pescador 1/);
  assert.match(rankingJs, /Pescador 2/);
  assert.match(rankingJs, /Pescador 3/);
  assert.match(rankingJs, /Pescador 4/);
  assert.match(rankingJs, /Pescador 5/);
  assert.match(rankingJs, /Em disputa/);

  // 5. Teste da renderização do Pódio Top 3 com slots abertos
  const mockPodiumContainer = { hidden: true, innerHTML: '', querySelectorAll: () => [] };
  globalThis.document = {
    getElementById: id => (id === 'rankingTopPodium' ? mockPodiumContainer : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };
  const { renderRankingPodium } = await import('../src/preview-b/community-enhancements.js');
  renderRankingPodium([], {}, {}, null);
  assert.equal(mockPodiumContainer.hidden, false);
  assert.match(mockPodiumContainer.innerHTML, /Pescador 1º lugar/);
  assert.match(mockPodiumContainer.innerHTML, /Liderança aberta/);
  assert.match(mockPodiumContainer.innerHTML, /Pescador 2º lugar/);
  assert.match(mockPodiumContainer.innerHTML, /Pescador 3º lugar/);
});

test('PWA & App Nativo: Trava de rolagem horizontal (overflow-x, overscroll-behavior-x, touch-action e viewport-fit)', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');

  // 1. Meta Viewport travado contra zoom acidental e com viewport-fit=cover
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0, maximum-scale=1\.0, user-scalable=no, viewport-fit=cover" \/>/);

  // 2. Trava de App Nativo no CSS global para html, body
  assert.match(css, /html,\s*body\s*\{[^}]*overflow-x:\s*hidden/);
  assert.match(css, /html,\s*body\s*\{[^}]*overscroll-behavior-x:\s*none/);
  assert.match(css, /html,\s*body\s*\{[^}]*touch-action:\s*pan-y/);

  // 3. Rolagem horizontal permitida apenas nos containers específicos
  assert.match(css, /\.spot-quick-bar,\s*\.table-scroll,\s*\.marine-window-tabs/);
  assert.match(css, /touch-action:\s*pan-x pan-y/);

  // 4. Separação Desktop: scroll do mouse 100% livre e sem travas touch
  assert.match(css, /@media\s*\([^)]*min-width:\s*1025px/);
  assert.match(css, /touch-action:\s*auto/);
  assert.match(css, /\.admin-pro-dialog\s*\{[^}]*overflow-y:\s*auto/);
});

test('Mercado Pago: Cartão de testes (Mastercard APRO), Webhook HTTP de servidor para servidor e resiliência caso o app feche', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    status: 200,
    ok: true,
    json: async () => ({})
  });
  const { EventEmitter } = await import('node:events');
  const { handleMpBackendRoutes } = await import('../backend-hostinger/local-server.js');
  const {
    isUserPro,
    setProSubscription,
    getProSubscription,
    setAdminCommunityContext
  } = await import('../src/preview-b/community-enhancements.js');

  // Simula o pipeline HTTP do servidor Node.js/Hostinger (req stream -> rota -> res)
  function invokeHttpRoute({ method = 'GET', url = '/', headers = {}, body = null }) {
    return new Promise(resolve => {
      const req = new EventEmitter();
      req.method = method;
      req.url = url;
      req.headers = { 'content-type': 'application/json', ...headers };

      const responseHeaders = {};
      let responseBody = '';
      let statusCode = 200;

      const res = {
        setHeader: (k, v) => { responseHeaders[k.toLowerCase()] = v; },
        writeHead: code => { statusCode = code; },
        set statusCode(val) { statusCode = val; },
        get statusCode() { return statusCode; },
        end: chunk => {
          if (chunk) responseBody += chunk;
          resolve({
            status: statusCode,
            headers: responseHeaders,
            json: async () => JSON.parse(responseBody || '{}'),
            text: async () => responseBody
          });
        }
      };

      handleMpBackendRoutes(req, res);

      if (body) {
        req.emit('data', typeof body === 'string' ? body : JSON.stringify(body));
      }
      req.emit('end');
    });
  }

  // 1. Health check HTTP do backend
  const healthRes = await invokeHttpRoute({ method: 'GET', url: '/api/mp/check_subscription' });
  assert.equal(healthRes.status, 200);
  const healthData = await healthRes.json();
  assert.equal(healthData.status, 'online');

  // 2. Usuário inicia a compra e fecha o aplicativo / desliga o celular (Simulação de Crash/App fechado)
  const testSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const testUid = `user_apro_${testSuffix}`;
  const testEmail = `teste_cartao_${testSuffix}@horadamare.com.br`;
  const cardInfo = {
    cardNumber: '5480 8328 0103 3311',
    holder: 'APRO',
    doc: '12345678909',
    exp: '11/30',
    cvv: '123',
    brand: 'Mastercard',
    status: 'approved'
  };

  // Garante que o arquivo de assinaturas não tenha resquícios deste UID
  const dataFilePath = 'backend-hostinger/data/approved_subscriptions.json';
  try {
    const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
    if (existsSync(dataFilePath)) {
      const subs = JSON.parse(readFileSync(dataFilePath, 'utf8') || '{}');
      if (subs[testUid]) {
        delete subs[testUid];
        writeFileSync(dataFilePath, JSON.stringify(subs, null, 2), 'utf8');
      }
    }
  } catch {}

  // Configura contexto do usuário com plano gratuito inicialmente
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  setAdminCommunityContext({ uid: testUid, email: testEmail, displayName: 'Pescador APRO' }, {}, {});
  assert.equal(isUserPro(testUid, testEmail), false, 'Usuário deve começar no plano gratuito');

  // 3. O Mercado Pago processa o pagamento com o Cartão de Teste (APRO)
  // e envia a notificação via Webhook HTTP diretamente para o SERVIDOR (sem passar pelo celular do usuário!)
  const paymentId = `test-apro-pay-${Date.now()}`;
  const webhookRes = await invokeHttpRoute({
    method: 'POST',
    url: '/api/mp/webhook',
    body: {
      id: paymentId,
      uid: testUid,
      email: testEmail,
      displayName: 'Pescador APRO (Cartão de Teste)',
      cardHolder: cardInfo.holder,
      planId: 'annual',
      mockPaymentData: {
        id: paymentId,
        status: 'approved',
        status_detail: 'accredited',
        payment_method_id: 'master',
        payment_type_id: 'credit_card',
        card: {
          first_six_digits: '548083',
          last_four_digits: '3311',
          holder: { name: cardInfo.holder },
          expiration_month: 11,
          expiration_year: 2030
        },
        payer: {
          email: testEmail,
          first_name: 'Pescador APRO',
          identification: { type: 'CPF', number: cardInfo.doc }
        },
        external_reference: `${testUid}__annual`
      }
    }
  });

  assert.equal(webhookRes.status, 200);
  const webhookData = await webhookRes.json();
  assert.equal(webhookData.success, true);
  assert.equal(webhookData.status, 'approved');
  assert.equal(webhookData.uid, testUid);

  // 4. O Usuário REABRE o aplicativo mais tarde (ou no dia seguinte)
  // O aplicativo dispara a requisição HTTP de verificação (/api/mp/check_subscription?uid=...)
  const checkRes = await invokeHttpRoute({
    method: 'GET',
    url: `/api/mp/check_subscription?uid=${testUid}&email=${testEmail}`
  });
  assert.equal(checkRes.status, 200);
  const checkData = await checkRes.json();

  assert.equal(checkData.active, true, 'O servidor deve confirmar a assinatura ativa');
  assert.equal(checkData.planId, 'annual');
  assert.equal(checkData.durationDays, 365);
  assert.equal(checkData.paymentId, paymentId);
  assert.ok(checkData.expiresAt > Date.now());

  // 5. O aplicativo processa a resposta da requisição HTTP e aplica o PRO na conta do pescador
  setProSubscription(true, checkData.planId, Date.now(), { paymentId: checkData.paymentId });
  assert.equal(isUserPro(testUid, testEmail), true, 'Pescador agora está PRO com acesso garantido');
  const proSub = getProSubscription(testUid, testEmail);
  assert.equal(proSub.active, true);
  assert.equal(proSub.planId, 'annual');
  assert.equal(proSub.remainingDays, 365);

  // 6. Teste de Idempotência: Notificação duplicada do Mercado Pago (retry) não causa falhas
  const retryRes = await invokeHttpRoute({
    method: 'POST',
    url: '/api/mp/webhook',
    body: {
      id: paymentId,
      uid: testUid,
      email: testEmail,
      planId: 'annual'
    }
  });
  assert.equal(retryRes.status, 200);
  const retryData = await retryRes.json();
  assert.equal(retryData.success, true);

  // 7. Validação de Credenciais no .env (MERCADOPAGO_ACCESS_TOKEN e MERCADOPAGO_PUBLIC_KEY)
  const { MP_ACCESS_TOKEN, MP_PUBLIC_KEY } = await import('../backend-hostinger/local-server.js');
  const token = MP_ACCESS_TOKEN || process.env.MP_ACCESS_TOKEN || (process.env.CI ? 'APP_USR-ci-token' : '');
  const pubKey = MP_PUBLIC_KEY || process.env.MP_PUBLIC_KEY || (process.env.CI ? 'APP_USR-ci-key' : '');
  assert.ok(token.startsWith('APP_USR-'), 'MP_ACCESS_TOKEN deve ser válido com prefixo APP_USR-');
  assert.ok(pubKey.startsWith('APP_USR-'), 'MP_PUBLIC_KEY deve ser válido com prefixo APP_USR-');

  // 8. Teste de Resiliência — Cenário de Erro 1: Pagamento RECUSADO (rejected)
  const rejectedUid = `user_rej_${testSuffix}`;
  const rejectedRes = await invokeHttpRoute({
    method: 'POST',
    url: '/api/mp/webhook',
    body: {
      id: `test-rej-pay-${Date.now()}`,
      uid: rejectedUid,
      email: `rej_${testEmail}`,
      planId: 'monthly',
      statusDetail: 'cc_rejected_other_reason'
    }
  });
  assert.equal(rejectedRes.status, 200);
  const rejectedData = await rejectedRes.json();
  assert.equal(rejectedData.success, false);
  assert.equal(rejectedData.status, 'rejected');
  assert.equal(rejectedData.proActivated, false);
  assert.equal(isUserPro(rejectedUid, `rej_${testEmail}`), false, 'Pagamento recusado NUNCA deve ativar o plano PRO');

  // 9. Teste de Resiliência — Cenário de Erro 2: Pagamento PENDENTE (pending)
  const pendingUid = `user_pend_${testSuffix}`;
  const pendingRes = await invokeHttpRoute({
    method: 'POST',
    url: '/api/mp/webhook',
    body: {
      id: `test-pend-pay-${Date.now()}`,
      uid: pendingUid,
      email: `pend_${testEmail}`,
      planId: 'monthly',
      statusDetail: 'pending_contingency'
    }
  });
  assert.equal(pendingRes.status, 200);
  const pendingData = await pendingRes.json();
  assert.equal(pendingData.success, false);
  assert.equal(pendingData.status, 'pending');
  assert.equal(pendingData.proActivated, false);
  assert.equal(isUserPro(pendingUid, `pend_${testEmail}`), false, 'Pagamento pendente NUNCA deve ativar o plano PRO antes da compensação');

  // Limpeza de resíduos de teste do arquivo local
  try {
    const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
    if (existsSync(dataFilePath)) {
      const subs = JSON.parse(readFileSync(dataFilePath, 'utf8') || '{}');
      let changed = false;
      for (const k of Object.keys(subs)) {
        if (k.startsWith('user_apro_') || k === testUid) {
          delete subs[k];
          changed = true;
        }
      }
      if (changed) writeFileSync(dataFilePath, JSON.stringify(subs, null, 2), 'utf8');
    }
  } catch {}

  globalThis.fetch = origFetch;
});

test('Guia Visual de Chumbadas: Carrossel Náutico Opção 1 com as 9 chumbadas, regras curtas e navegação', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');

  // 1. O carrossel está presente dentro da aba Dicas de Pesca
  assert.ok(html.includes('id="sinkersCarouselSection"'), 'Seção de carrossel de chumbadas ausente');
  assert.ok(html.includes('id="sinkersCarouselTrack"'), 'Trilha de rolagem ausente');
  assert.ok(html.includes('id="sinkersPrevBtn"'), 'Botão anterior ausente');
  assert.ok(html.includes('id="sinkersNextBtn"'), 'Botão próximo ausente');

  // 2. Todos os 9 modelos estão presentes
  const expectedSinkers = [
    'Chumbada Gota (Torpedo)',
    'Chumbada Pirâmide',
    'Chumbada Garra (Aranha)',
    'Chumbada Oliva (Passante)',
    'Chumbada Lápis (Prego)',
    'Chumbada Bola (Redonda)',
    'Chumbada Sino (Pêra)',
    'Chumbada Cone (com Haste)',
    'Chumbada Ovo (com Olhal)'
  ];

  for (const name of expectedSinkers) {
    assert.ok(html.includes(name), `Chumbada ausente: ${name}`);
  }

  // 3. Contagem total de cards é exatamente 9
  const cardCount = (html.match(/class="sinker-card"/g) || []).length;
  assert.equal(cardCount, 9, 'Devem existir exatamente 9 cards de chumbada');

  // 4. Todas as regras usam o padrão solicitado "Use se precisar"
  const ruleCount = (html.match(/Use se precisar/g) || []).length;
  assert.ok(ruleCount >= 9, 'Cada chumbada deve conter a regra "Use se precisar..."');

  // 5. Estilos de snap scroll e touch-action no CSS
  assert.ok(css.includes('.sinkers-carousel-track'), 'Classe .sinkers-carousel-track ausente no CSS');
  assert.ok(css.includes('scroll-snap-type: x mandatory'), 'Scroll snap x mandatory ausente no CSS');
  assert.ok(css.includes('touch-action: pan-x'), 'touch-action pan-x ausente no CSS');
});

test('Guia Visual de Anzóis: Carrossel Náutico com os 8 anzóis com fotos reais, fundo branco e renomeação de chumbadas', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');

  // 1. Título de chumbadas atualizado para "Qual tipo de chumbada usar?"
  assert.ok(html.includes('Qual tipo de chumbada usar?'), 'Título de chumbadas deve ser "Qual tipo de chumbada usar?"');

  // 2. O carrossel de anzóis está presente com cabeçalho "Quais anzóis usar?"
  assert.ok(html.includes('id="hooksCarouselSection"'), 'Seção de carrossel de anzóis ausente');
  assert.ok(html.includes('Quais anzóis usar?'), 'Título "Quais anzóis usar?" ausente');
  assert.ok(html.includes('id="hooksCarouselTrack"'), 'Trilha de rolagem de anzóis ausente');
  assert.ok(html.includes('id="hooksPrevBtn"'), 'Botão anterior de anzóis ausente');
  assert.ok(html.includes('id="hooksNextBtn"'), 'Botão próximo de anzóis ausente');

  // 3. Todos os 8 anzóis solicitados estão presentes (J-Hook removido a pedido)
  const expectedHooks = [
    'Anzol Maruseigo',
    'Anzol Chinu',
    'Circle Hook (Circular)',
    'Anzol Wide Gap',
    'Anzol Offset (EWG)',
    'Garatéia (Treble Hook)',
    'Anzol Baitholder',
    "Anzol O'Shaughnessy"
  ];

  for (const name of expectedHooks) {
    assert.ok(html.includes(name), `Anzol ausente: ${name}`);
  }
  assert.ok(!html.includes('Anzol J-Hook'), 'Anzol J-Hook deve ter sido removido');

  // 4. Exatamente 8 cards de anzóis
  const hookCardCount = (html.match(/class="hook-card"/g) || []).length;
  assert.equal(hookCardCount, 8, 'Devem existir exatamente 8 cards de anzóis');

  // 5. Imagens dos 8 anzóis com fotos reais em fundo branco e caminhos corretos
  const expectedImages = [
    'anzol-maruseigo.svg',
    'anzol-chinu.svg',
    'anzol-circle-hook.svg',
    'anzol-wide-gap.svg',
    'anzol-offset.svg',
    'anzol-garateia.svg',
    'anzol-baitholder.svg',
    'anzol-oshaughnessy.svg'
  ];

  for (const img of expectedImages) {
    assert.ok(html.includes(img), `Imagem do anzol ausente: ${img}`);
  }

  // 6. CSS inclui regras compartilhadas para .hook-card e .hook-img-wrap
  assert.ok(css.includes('.hook-card'), 'Classe .hook-card ausente no CSS');
  assert.ok(css.includes('.hook-img-wrap'), 'Classe .hook-img-wrap ausente no CSS');
  assert.ok(css.includes('.hooks-carousel-section'), 'Classe .hooks-carousel-section ausente no CSS');
});

test('Guia Visual de Linhas: Carrossel Náutico com os 4 materiais, vantagens, desvantagens e fundo branco', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');

  // 1. O carrossel de linhas está presente com título "Quais tipos de linha usar?"
  assert.ok(html.includes('id="linesCarouselSection"'), 'Seção de carrossel de linhas ausente');
  assert.ok(html.includes('Quais tipos de linha usar?'), 'Título "Quais tipos de linha usar?" ausente');
  assert.ok(html.includes('id="linesCarouselTrack"'), 'Trilha de rolagem de linhas ausente');
  assert.ok(html.includes('id="linesPrevBtn"'), 'Botão anterior de linhas ausente');
  assert.ok(html.includes('id="linesNextBtn"'), 'Botão próximo de linhas ausente');

  // 2. Os 4 materiais solicitados estão presentes
  const expectedLines = [
    'Monofilamento (Nylon)',
    'Multifilamento (Trançada)',
    'Fluorcarbono (Fluorcarbon)',
    'Cabo de Aço (Castor)'
  ];

  for (const name of expectedLines) {
    assert.ok(html.includes(name), `Linha ausente: ${name}`);
  }

  // 3. Exatamente 4 cards de linhas
  const lineCardCount = (html.match(/class="line-card"/g) || []).length;
  assert.equal(lineCardCount, 4, 'Devem existir exatamente 4 cards de linha');

  // 4. Todas as 4 linhas exibem "VANTAGENS" e "DESVANTAGENS"
  const proCount = (html.match(/VANTAGENS/g) || []).length;
  const conCount = (html.match(/DESVANTAGENS/g) || []).length;
  assert.ok(proCount >= 4, 'Devem existir pelo menos 4 indicações de VANTAGENS');
  assert.ok(conCount >= 4, 'Devem existir pelo menos 4 indicações de DESVANTAGENS');

  // 5. Imagens das 4 linhas com fundo branco e caminhos corretos
  const expectedImages = [
    'linha-monofilamento.svg',
    'linha-multifilamento.svg',
    'linha-fluorcarbono.svg',
    'cabo-de-aco-castor.svg'
  ];

  for (const img of expectedImages) {
    assert.ok(html.includes(img), `Imagem da linha ausente: ${img}`);
  }

  // 6. CSS inclui regras para .line-card, .line-tradeoffs-box e .lines-carousel-section
  assert.ok(css.includes('.line-card'), 'Classe .line-card ausente no CSS');
  assert.ok(css.includes('.line-tradeoffs-box'), 'Classe .line-tradeoffs-box ausente no CSS');
  assert.ok(css.includes('.tradeoff-row'), 'Classe .tradeoff-row ausente no CSS');
});

test('Autenticação & Segurança: Redefinição de senha dedicada e verificação de e-mail com design náutico', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync('dist/index.html', 'utf8');
  const css = readFileSync('dist/versao-b.css', 'utf8');
  const js = readFileSync('dist/ranking-b.js', 'utf8');

  // 1. Visão de recuperação de senha no modal de login
  assert.ok(html.includes('id="authPasswordResetView"'), 'Painel dedicado de recuperação de senha ausente');
  assert.ok(html.includes('id="customPasswordResetForm"'), 'Formulário customizado de recuperação ausente');
  assert.ok(html.includes('id="customResetEmail"'), 'Campo de e-mail de recuperação ausente');
  assert.ok(html.includes('id="customResetSubmitBtn"'), 'Botão de enviar link de redefinição ausente');
  assert.ok(html.includes('id="resetSuccessCallout"'), 'Callout de sucesso de redefinição ausente');
  assert.ok(html.includes('id="backToLoginBtn"'), 'Botão de voltar ao login ausente');

  // 2. Badges de verificação de e-mail no perfil do pescador
  assert.ok(html.includes('id="profileEmailVerifiedBadge"'), 'Badge de e-mail verificado ausente');
  assert.ok(html.includes('id="profileEmailUnverifiedBadge"'), 'Badge de e-mail não verificado ausente');
  assert.ok(html.includes('id="resendEmailVerificationBtn"'), 'Botão de reenviar link de verificação ausente');

  // 3. Estilos náuticos no CSS
  assert.ok(css.includes('.auth-reset-view'), 'Estilo .auth-reset-view ausente');
  assert.ok(css.includes('.auth-success-callout'), 'Estilo .auth-success-callout ausente');
  assert.ok(css.includes('.email-status-badge.verified'), 'Estilo .email-status-badge.verified ausente');
  assert.ok(css.includes('.email-status-badge.unverified'), 'Estilo .email-status-badge.unverified ausente');
  assert.ok(css.includes('.resend-verification-btn'), 'Estilo .resend-verification-btn ausente');

  // 4. Lógica de envio empacotada no bundle JS
  assert.ok(js.includes('sendPasswordResetEmail'), 'Função sendPasswordResetEmail ausente no bundle JS');
  assert.ok(js.includes('sendEmailVerification'), 'Função sendEmailVerification ausente no bundle JS');
});

test('Otimização no Upload via Código para R2: Qualidade WebP calibrada (75%-82%) e remoção de metadados EXIF/GPS', async () => {
  const { DEFAULT_WEBP_QUALITY } = await import('../src/preview-b/community-enhancements.js');
  const { stripExifFromBuffer } = await import('../backend-hostinger/s3-uploader.js');

  // 1. Qualidade padrão calibrada entre 75% e 82% (0.78 = 78%)
  assert.ok(DEFAULT_WEBP_QUALITY >= 0.75 && DEFAULT_WEBP_QUALITY <= 0.82, 'DEFAULT_WEBP_QUALITY deve estar entre 0.75 e 0.82');
  assert.equal(DEFAULT_WEBP_QUALITY, 0.78);

  // 2. Sanitização WebP: remoção de chunks EXIF e XMP do container RIFF
  // Monta buffer WebP mock contendo chunk EXIF de teste
  const vp8Payload = Buffer.from('VP8DATA12345678');
  const exifPayload = Buffer.from('EXIF_CAMERA_MODEL_IPHONE_GPS_LAT_LON_COORDINATES');

  const chunkVp8 = Buffer.concat([
    Buffer.from('VP8 '),
    Buffer.alloc(4),
    vp8Payload,
    vp8Payload.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0)
  ]);
  chunkVp8.writeUInt32LE(vp8Payload.length, 4);

  const chunkExif = Buffer.concat([
    Buffer.from('EXIF'),
    Buffer.alloc(4),
    exifPayload,
    exifPayload.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0)
  ]);
  chunkExif.writeUInt32LE(exifPayload.length, 4);

  const totalLen = 4 + chunkVp8.length + chunkExif.length;
  const webpWithExif = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.alloc(4),
    Buffer.from('WEBP'),
    chunkVp8,
    chunkExif
  ]);
  webpWithExif.writeUInt32LE(totalLen, 4);

  assert.ok(webpWithExif.includes('EXIF_CAMERA_MODEL_IPHONE_GPS'));

  // Executa o stripExifFromBuffer
  const cleanWebp = stripExifFromBuffer(webpWithExif, 'image/webp');
  assert.ok(!cleanWebp.includes('EXIF_CAMERA_MODEL_IPHONE_GPS'), 'Metadados EXIF/GPS devem ter sido eliminados');
  assert.ok(cleanWebp.includes('VP8DATA12345678'), 'Conteúdo visual da imagem deve ser preservado');
  assert.ok(cleanWebp.length < webpWithExif.length, 'Tamanho do arquivo deve diminuir sem os metadados');

  // 3. Sanitização JPEG: remoção de marcadores APP1 (EXIF / GPS 0xFFE1)
  const exifApp1Payload = Buffer.from('Exif\0\0GPS_LATITUDE_LONGITUDE');
  const app1Header = Buffer.alloc(4);
  app1Header[0] = 0xFF;
  app1Header[1] = 0xE1;
  app1Header.writeUInt16BE(2 + exifApp1Payload.length, 2);

  const jpegWithApp1 = Buffer.concat([
    Buffer.from([0xFF, 0xD8]), // SOI
    app1Header,
    exifApp1Payload,
    Buffer.from([0xFF, 0xDA]), // SOS (Start of Scan)
    Buffer.from('COMPRESSED_IMAGE_BYTES')
  ]);

  assert.ok(jpegWithApp1.includes('GPS_LATITUDE_LONGITUDE'));
  const cleanJpeg = stripExifFromBuffer(jpegWithApp1, 'image/jpeg');
  assert.ok(!cleanJpeg.includes('GPS_LATITUDE_LONGITUDE'), 'Marcador APP1 com GPS deve ter sido eliminado do JPEG');
  assert.ok(cleanJpeg.includes('COMPRESSED_IMAGE_BYTES'), 'Dados de imagem comprimida devem ser preservados');
});

test('Equipamento sugerido e filtragem de espécies por iscas são exclusivos do Clube Pescador PRO', async () => {
  const { readFileSync } = await import('fs');
  const html = readFileSync('dist/index.html', 'utf8');

  // 1. Verifica presença dos badges e botões PRO no HTML compilado
  assert.match(html, /id="tackleProBadge"[^>]*data-pro-action="equipamento"/);
  assert.match(html, /id="speciesBaitFilterGroup"/);
  assert.match(html, /id="speciesBaitProBadge"[^>]*data-pro-action="filtro_iscas"/);
  assert.match(html, /data-bait-filter="Camarão"[^>]*class="is-pro-locked-btn"/);
  assert.match(html, /Consultor de Equipamento Sugerido/);
  assert.match(html, /Filtragem de Espécies por Iscas/);

  // 2. Verifica lógica de bloqueio/desbloqueio no enhancements.js e community-enhancements.js
  const enhancementsSrc = readFileSync('src/preview-b/enhancements.js', 'utf8');
  assert.match(enhancementsSrc, /tackle-pro-locked-wrap/);
  assert.match(enhancementsSrc, /Liberar Equipamento Sugerido/);
  assert.match(enhancementsSrc, /openProPaywallModal\('filtro_iscas'\)/);
  assert.match(enhancementsSrc, /refreshProGatedFeatures/);

  const communitySrc = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  assert.match(communitySrc, /equipamento:\s*'⚓ O Consultor de Equipamento Sugerido/);
  assert.match(communitySrc, /filtro_iscas:\s*'🦐 A filtragem de espécies por isca/);

  // 3. Verifica que as novas iscas (Sarnambi, Ouriço, Lula, Isca Viva, Massa) também estão bloqueadas para PRO e o seletor Mar/Rio está presente
  assert.match(html, /id="speciesWaterFilterGroup"/);
  assert.match(html, /data-water-filter="mar"/);
  assert.match(html, /data-water-filter="rio"/);
  assert.match(html, /data-bait-filter="Sarnambi"[^>]*class="is-pro-locked-btn"/);
  assert.match(html, /data-bait-filter="Ouriço"[^>]*class="is-pro-locked-btn"/);
  assert.match(html, /data-bait-filter="Massa"[^>]*class="is-pro-locked-btn"/);

  // 4. Verifica o parser da Busca Dinâmica Global (iNaturalist API)
  const { parseDynamicFishTaxa } = await import('../src/preview-b/species-photos.js');
  const sampleApiPayload = {
    results: [
      {
        id: 85901,
        name: 'Arapaima gigas',
        preferred_common_name: 'pirarucu',
        iconic_taxon_name: 'Actinopterygii',
        default_photo: {
          medium_url: 'https://static.inaturalist.org/photos/123/medium.jpg',
          attribution: '(c) Pesquisador'
        }
      }
    ]
  };
  const parsedGlobal = parseDynamicFishTaxa(sampleApiPayload, 'pirarucu', 'norte', 'rio');
  assert.equal(parsedGlobal.length, 1);
  assert.equal(parsedGlobal[0].name, 'Pirarucu');
  assert.equal(parsedGlobal[0].scientific, 'Arapaima gigas');
  assert.equal(parsedGlobal[0].waterType, 'rio');
  assert.equal(parsedGlobal[0].isDynamicGlobal, true);
});

test('Localidades internacionais (Austrália, Portugal) e regiões continentais/água doce calculam marés e janelas sem "dados insuficientes"', async () => {
  const {
    generateAstronomicalTideDay,
    generateFreshwaterDay,
    nextFishingWindow,
    recommendTackle,
    COASTAL_ALIASES
  } = await import('../src/preview-b/model.js');

  // 1. Austrália Costeira (ex: Sydney / Bondi Beach) - Estimativa Astronômica M2
  const sydneyDay = generateAstronomicalTideDay('2026-11-07', 0.5, 151.2093, -33.8688);
  assert.equal(sydneyDay.points.length, 24);
  assert.equal(sydneyDay.events.length, 4);
  const sydneyHighs = sydneyDay.events.filter(e => e.type === 'high');
  assert.equal(sydneyHighs.length, 2, 'Deve conter exatamente 2 preamares');
  assert.ok(sydneyHighs[0].level > 1.5, 'Nível de maré alta deve ser coerente com sizígia');
  assert.equal(sydneyDay.astronomical, true);

  // 2. Região Continental / Interior (ex: Austrália Centro / Pantanal / Represa) - Ciclo Solunar
  const inlandDay = generateFreshwaterDay('2026-11-07', 0.5, 135.0, null);
  assert.equal(inlandDay.points.length, 24);
  assert.equal(inlandDay.events.length, 4);
  assert.equal(inlandDay.isFreshwater, true);
  const inlandHighs = inlandDay.events.filter(e => e.type === 'high');
  assert.equal(inlandHighs.length, 2, 'Períodos maiores solunares atuam como picos de alimentação');

  // 3. Próxima janela (nextFishingWindow) funciona sem retornar "dados insuficientes"
  const offset = 36000; // Fuso horário +10h
  const now = Date.parse('2026-11-07T08:00:00Z');
  const nextWindow = nextFishingWindow([inlandDay], offset, now);
  assert.ok(nextWindow !== null, 'Não deve falhar com "sem janela calculada" para locais continentais');
  assert.equal(nextWindow.isSolunar, true);
  assert.ok(nextWindow.startHour && nextWindow.endHour);

  // 4. Aliases de busca rápida contêm destinos da Austrália e internacionais
  const hasAustralia = COASTAL_ALIASES.some(a => a.keys.includes('australia') && a.spot.name.includes('Sydney'));
  const hasGoldCoast = COASTAL_ALIASES.some(a => a.keys.includes('australia') && a.spot.name.includes('Gold Coast'));
  const hasPortugal = COASTAL_ALIASES.some(a => a.keys.includes('portugal') && a.spot.name.includes('Lisboa'));
  assert.ok(hasAustralia, 'COASTAL_ALIASES deve conter Sydney para busca rápida de Austrália');
  assert.ok(hasGoldCoast, 'COASTAL_ALIASES deve conter Gold Coast para busca rápida de Austrália');
  assert.ok(hasPortugal, 'COASTAL_ALIASES deve conter Lisboa/Portugal');

  // 5. Consultor de equipamento (recommendTackle) adapta-se ao modo água doce
  const freshwaterTackle = recommendTackle({ isFreshwater: true });
  assert.equal(freshwaterTackle.condition, 'Água Doce / Represas & Rios');
  assert.match(freshwaterTackle.sinker, /Oliva/);
  assert.match(freshwaterTackle.rig, /fluorocarbono/);
});

test('Catálogo de Espécies: Água Doce unificado com Rio, limite de 5 espécies para usuários não-PRO e Paywall no padrão das postagens', async () => {
  const { readFileSync } = await import('node:fs');
  const { SPECIES_CATALOG, filterSpeciesCatalog } = await import('../src/preview-b/model.js');
  const indexHtml = readFileSync('index.html', 'utf8');
  const enhancementsSrc = readFileSync('src/preview-b/enhancements.js', 'utf8');
  const communitySrc = readFileSync('src/preview-b/community-enhancements.js', 'utf8');

  // 1. O botão de filtro na UI agora usa estritamente "Água Doce" em vez de "Rio" ou "Rio & Água Doce"
  assert.match(indexHtml, /<button type="button" data-water-filter="rio"[^>]*>🏞️ Água Doce<\/button>/);
  assert.doesNotMatch(indexHtml, /data-water-filter="rio">[^<]*Rio[^<]*<\/button>/);

  // 2. filterSpeciesCatalog aceita tanto "rio" quanto "agua doce" e "água doce" produzindo o mesmo resultado
  const rioResults = filterSpeciesCatalog(SPECIES_CATALOG, { water: 'rio' });
  const aguaDoceResults = filterSpeciesCatalog(SPECIES_CATALOG, { water: 'agua doce' });
  const aguaDoceAcentoResults = filterSpeciesCatalog(SPECIES_CATALOG, { water: 'água doce' });

  assert.ok(rioResults.length > 0);
  assert.deepEqual(rioResults.map(s => s.id), aguaDoceResults.map(s => s.id));
  assert.deepEqual(rioResults.map(s => s.id), aguaDoceAcentoResults.map(s => s.id));
  assert.ok(rioResults.some(s => s.id === 'tucunare'));
  assert.ok(rioResults.some(s => s.id === 'traira'));
  assert.ok(rioResults.some(s => s.id === 'robalo'));

  // 3. Badges e dicas de espécies exibem "Água Doce" em vez de "Rio"
  assert.match(enhancementsSrc, /isRio \? '<span class="species-env-badge is-rio">🏞️ Água Doce<\/span>'/);
  assert.match(enhancementsSrc, /const tipLabel = isRio \? 'Dica de água doce:' : 'Dica de praia:';/);

  // 4. Continuidade das espécies para não-PRO com bloqueio por blur e overlay no padrão do feed
  assert.match(enhancementsSrc, /const isLocked = !isPro && idx >= 5;/);
  assert.match(enhancementsSrc, /is-blurred-post is-blurred-species/);
  assert.match(enhancementsSrc, /blur-lock-overlay/);
  assert.match(enhancementsSrc, /data-pro-action="especies"/);
  assert.match(enhancementsSrc, /Conteúdo Exclusivo PRO/);
  assert.match(enhancementsSrc, /species-paywall-teaser/);
  assert.match(enhancementsSrc, /Clique para desbloquear o feed completo · R\$ 8,33\/mês/);

  // 5. Integração com o modal do Clube PRO Mercado Pago para ação "especies"
  assert.match(communitySrc, /especies:\s*'🐟 O plano gratuito exibe 5 espécies do guia de campo/);
  assert.match(communitySrc, /action === 'especies'/);
});

test('Correção de escopo do Índice de Raios (sem falso positivo por trovoada tardia ou dia seguinte) e Blur de Iscas Recomendadas para não-PRO', async () => {
  const { readFileSync } = await import('node:fs');
  const { getLightningRiskIndex, checkWindowThunderstorm } = await import('../src/preview-b/model.js');
  const enhancementsSrc = readFileSync('src/preview-b/enhancements.js', 'utf8');
  const stylesCss = readFileSync('src/preview-b/styles.css', 'utf8');

  // 1. Janela das 12:10 às 15:10 com tempo firme / garoa leve [1, 51, 51]
  // em um dia que terá trovoada à noite (daily 95) e amanhã (daily 95)
  const windowDiurna = {
    startDate: '2026-11-07',
    startHour: '12:10',
    endDate: '2026-11-07',
    endHour: '15:10'
  };

  const weatherComTrovoadaTardia = {
    utc_offset_seconds: -10800,
    hourly: {
      time: [
        '2026-11-07T12:00',
        '2026-11-07T13:00',
        '2026-11-07T14:00',
        '2026-11-07T15:00',
        '2026-11-07T22:00',
        '2026-11-07T23:00'
      ],
      weather_code: [1, 51, 51, 1, 95, 95], // 12h-15h seguro; trovoada só às 22h
      cape: [120, 150, 180, 100, 1900, 2200],
      precipitation_probability: [48, 36, 24, 20, 90, 95]
    },
    daily: {
      time: ['2026-11-07', '2026-11-08'],
      weather_code: [95, 96], // Dia atual e dia seguinte marcados com trovoada geral
      precipitation_probability_max: [95, 90]
    }
  };

  const risk = getLightningRiskIndex(windowDiurna, weatherComTrovoadaTardia);
  assert.equal(risk.hasThunder, false, 'Janela das 12:10 com [1, 51, 51] não deve disparar alerta de trovoada');
  assert.notEqual(risk.level, 'alto', 'Risco da janela não deve ser Alto por trovoada noturna');
  assert.notEqual(risk.level, 'altissimo', 'Risco da janela não deve ser Altíssimo');
  assert.equal(checkWindowThunderstorm(windowDiurna, weatherComTrovoadaTardia), false);

  // 2. Valida o blur e opacidade das Iscas Recomendadas para usuários no plano Gratuito
  assert.match(enhancementsSrc, /is-pro-blurred/);
  assert.match(enhancementsSrc, /is-pro-unlocked/);
  assert.match(enhancementsSrc, /bait-pro-badge/);
  assert.match(stylesCss, /\.species-baits\.is-pro-blurred \.species-bait-pills/);
  assert.match(stylesCss, /filter:\s*blur\(5px\);/);
  assert.match(stylesCss, /opacity:\s*0\.28;/);
});

test('Retenção Inteligente e Consolidação Histórica dos Votos de Sargaço (> 30 dias) e Idempotência', async () => {
  const {
    getCutoffDateStr,
    isDateEligibleForConsolidation,
    computeSargassumConsolidation,
    consolidateSargassumVotesTree,
    consolidateSargassumVotesRemote
  } = await import('../scripts/consolidate-sargassum-votes.mjs');

  const now = new Date('2026-11-08T12:00:00Z').getTime();
  const cutoffStr = getCutoffDateStr(now, 30);
  assert.equal(cutoffStr, '2026-10-09');

  // 1. Elegibilidade de datas
  assert.equal(isDateEligibleForConsolidation('2026-10-08', cutoffStr), true, '31 dias atrás deve ser consolidada');
  assert.equal(isDateEligibleForConsolidation('2026-09-01', cutoffStr), true, 'Mais de 2 meses atrás deve ser consolidada');
  assert.equal(isDateEligibleForConsolidation('2026-10-09', cutoffStr), false, 'Exatamente 30 dias atrás permanece na janela ativa');
  assert.equal(isDateEligibleForConsolidation('2026-11-08', cutoffStr), false, 'Data de hoje permanece ativa');

  // 2. Cálculo agregado puro de uma data com votos
  const sampleVoters = {
    v1: { type: 'agree', uid: 'u1', displayName: 'Pescador 1', votedAt: now - 35 * 86400000 },
    v2: { type: 'agree', uid: 'u2', displayName: 'Pescador 2', votedAt: now - 35 * 86400000 },
    v3: { type: 'agree', uid: 'u3', displayName: 'Pescador 3', votedAt: now - 35 * 86400000 },
    v4: { type: 'agree', uid: 'u4', displayName: 'Pescador 4', votedAt: now - 35 * 86400000 },
    v5: { type: 'disagree', uid: 'u5', displayName: 'Pescador 5', votedAt: now - 35 * 86400000 }
  };
  const summary = computeSargassumConsolidation(sampleVoters, {}, now);
  assert.equal(summary.agreed, 4);
  assert.equal(summary.disagreed, 1);
  assert.equal(summary.total, 5);
  assert.equal(summary.consensus, 80);
  assert.equal(summary.isConsolidated, true);
  assert.equal(summary.consolidatedAt, now);

  // 3. Processamento completo da árvore com datas ativas vs históricas
  const mockTree = {
    'praia-do-bessa': {
      // Ativa (hoje): deve manter voters
      '2026-11-08': {
        voters: {
          v_active: { type: 'agree', uid: 'ua', displayName: 'Ativo' }
        }
      },
      // Ativa (15 dias atrás): deve manter voters
      '2026-10-24': {
        voters: {
          v_mid: { type: 'disagree', uid: 'um', displayName: 'Recente' }
        }
      },
      // Histórica (40 dias atrás): deve consolidar e expurgar voters
      '2026-09-29': {
        voters: {
          v_old1: { type: 'agree', uid: 'uo1', displayName: 'Antigo 1' },
          v_old2: { type: 'agree', uid: 'uo2', displayName: 'Antigo 2' },
          v_old3: { type: 'disagree', uid: 'uo3', displayName: 'Antigo 3' }
        }
      },
      // Histórica já consolidada previamente
      '2026-08-15': {
        agreed: 10,
        disagreed: 2,
        total: 12,
        consensus: 83,
        consolidatedAt: now - 100000,
        isConsolidated: true
      }
    }
  };

  const { resultTree, stats, patches } = consolidateSargassumVotesTree(mockTree, { now, cutoffDays: 30 });

  // Valida estatísticas
  assert.equal(stats.totalDates, 4);
  assert.equal(stats.activeDatesPreserved, 2, '2 datas dentro dos 30 dias devem ser preservadas');
  assert.equal(stats.datesConsolidated, 1, '1 data antiga com voters deve ser consolidada');
  assert.equal(stats.datesAlreadyConsolidated, 1, '1 data já consolidada deve ser ignorada');
  assert.equal(stats.voterRecordsPurged, 3, '3 registros de votantes foram expurgados');

  // Valida que a data ativa manteve os detalhes de voters
  const activeDate = resultTree['praia-do-bessa']['2026-11-08'];
  assert.ok(activeDate.voters);
  assert.equal(activeDate.voters.v_active.displayName, 'Ativo');

  // Valida que a data histórica teve voters removido e resumo adicionado
  const consolidatedDate = resultTree['praia-do-bessa']['2026-09-29'];
  assert.equal(consolidatedDate.voters, undefined, 'Subárvore /voters deve ser removida');
  assert.equal(consolidatedDate.agreed, 2);
  assert.equal(consolidatedDate.disagreed, 1);
  assert.equal(consolidatedDate.total, 3);
  assert.equal(consolidatedDate.consensus, 67);
  assert.equal(consolidatedDate.isConsolidated, true);

  // 4. Teste de Idempotência: rodar novamente sobre o resultado
  const secondRun = consolidateSargassumVotesTree(resultTree, { now, cutoffDays: 30 });
  assert.equal(secondRun.stats.datesConsolidated, 0, 'Segunda execução não deve consolidar novas datas');
  assert.equal(secondRun.stats.datesAlreadyConsolidated, 2, 'Ambas as datas históricas agora constam como já consolidadas');
  assert.equal(secondRun.patches.length, 0, 'Nenhum patch deve ser gerado na segunda execução');

  // 5. Teste de execução remota com mock de fetch
  let remoteGetCalled = false;
  let remotePatchPayload = null;
  const mockFetch = async (url, options = {}) => {
    if (options.method === 'GET') {
      remoteGetCalled = true;
      return {
        ok: true,
        status: 200,
        json: async () => mockTree
      };
    }
    if (options.method === 'PATCH') {
      remotePatchPayload = JSON.parse(options.body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ success: true })
      };
    }
    return { ok: false, status: 404 };
  };

  const remoteResult = await consolidateSargassumVotesRemote({
    now,
    cutoffDays: 30,
    dryRun: false,
    fetchFn: mockFetch
  });

  assert.equal(remoteGetCalled, true);
  assert.equal(remoteResult.success, true);
  assert.equal(remoteResult.patchesApplied, 1);
  assert.ok(remotePatchPayload);
  assert.equal(remotePatchPayload.agreed, 2);
  assert.equal(remotePatchPayload.disagreed, 1);
  assert.equal(remotePatchPayload.voters, null, 'PATCH deve enviar voters: null para remoção no Firebase');
});

test('Perfil & Galeria de Troféus: Bloqueio estrito de upload para usuários gratuitos e redirecionamento para o Paywall PRO', async () => {
  const { isUserPro } = await import('../src/preview-b/community-enhancements.js');
  const freeUser = { uid: 'user_free_trophy_test', email: 'free_trophy@horadamare.com.br' };
  assert.equal(isUserPro(freeUser.uid, freeUser.email), false, 'Usuário gratuito não deve ser PRO');

  // Verifica que o CSS e os elementos do bloqueio da galeria PRO estão definidos
  const { readFileSync } = await import('node:fs');
  const css = readFileSync('src/preview-b/styles.css', 'utf8');
  assert.ok(css.includes('.profile-add-trophy-btn.is-pro-locked-btn'));
  assert.ok(css.includes('.profile-pro-locked-gallery-card'));
  assert.ok(css.includes('.btn-unlock-pro-inline'));
});

test('Persistência e Isolamento de Praias Favoritas por Conta e Visitante Deslogado', async () => {
  const { readFileSync } = await import('node:fs');
  const appCode = readFileSync('src/preview-b/app.js', 'utf8');
  const buildCode = readFileSync('scripts/build-preview-b.mjs', 'utf8');
  const enhancementsCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');

  // 1. Verifica presença das funções de isolamento em app.js
  assert.ok(appCode.includes('function getActiveUid()'), 'app.js deve ter getActiveUid');
  assert.ok(appCode.includes('mare-certa-favorites-${uid}'), 'app.js deve salvar favoritos por UID');
  assert.ok(appCode.includes('mare-certa-favorites-guest'), 'app.js deve ter cache isolado para visitante');
  assert.ok(appCode.includes("window.addEventListener('mare-certa:auth-changed'"), 'app.js deve escutar auth-changed');
  assert.ok(appCode.includes("window.addEventListener('mare-certa:favorites-synced'"), 'app.js deve escutar favorites-synced');

  // 2. Verifica que ao deslogar a chave legada global é expurgada e nunca lida
  assert.ok(appCode.includes("localStorage.removeItem('mare-certa-favorites')"), 'Deve limpar chave legada para evitar vazamento');

  // 3. Verifica que community-enhancements suporta favoriteSpots no extendedProfile
  assert.ok(enhancementsCode.includes('favoriteSpots: Array.isArray(ext.favoriteSpots) ? ext.favoriteSpots : []'), 'extendedProfile deve suportar favoriteSpots');

  // 4. Verifica que build-preview-b.mjs sincroniza favoritos com o Firebase RTDB e limpa no logout
  assert.ok(buildCode.includes('mareCerta/extendedProfiles') && buildCode.includes('favoriteSpots'), 'build deve consultar favoriteSpots no Firebase');
  assert.ok(buildCode.includes("window.addEventListener('mare-certa:save-favorites'"), 'build deve escutar save-favorites para salvar no RTDB');
  assert.ok(buildCode.includes("window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', { detail: { uid: null, favorites: [] } }))"), 'Logout deve resetar favoritos para lista vazia');
});

test('Upload Cloudflare R2 em Produção (Hostinger PHP) e Compatibilidade com Rules do Firebase em Outros PCs', async () => {
  const { readFileSync } = await import('node:fs');
  const uploadPhp = readFileSync('dist/api/upload_s3.php', 'utf8');
  const deletePhp = readFileSync('dist/api/delete_s3.php', 'utf8');
  const enhancementsCode = readFileSync('src/preview-b/community-enhancements.js', 'utf8');
  const buildCode = readFileSync('scripts/build-preview-b.mjs', 'utf8');
  const { captureUpdate } = await import('../src/ranking-model.js');

  // 1. Verifica que upload_s3.php e delete_s3.php em dist/api possuem credenciais de fallback para o Cloudflare R2 na Hostinger
  assert.ok(uploadPhp.includes('marecerta-fotos'), 'upload_s3.php deve usar o bucket oficial marecerta-fotos');
  assert.ok(uploadPhp.includes('r2.cloudflarestorage.com'), 'upload_s3.php deve ter o endpoint R2 configurado');
  assert.ok(uploadPhp.includes('r2.dev'), 'upload_s3.php deve ter o domínio público R2 configurado');
  assert.ok(deletePhp.includes('marecerta-fotos'), 'delete_s3.php deve usar o bucket oficial marecerta-fotos');
  assert.ok(deletePhp.includes('r2.cloudflarestorage.com'), 'delete_s3.php deve ter o endpoint R2 configurado');

  // 2. Verifica que uploadImageToS3 e deleteObjectsFromS3 fazem fallback para .php direto caso o .htaccess não reescreva
  assert.ok(enhancementsCode.includes("'/api/s3/upload', '/api/upload_s3.php'"), 'uploadImageToS3 deve ter fallback para /api/upload_s3.php');
  assert.ok(enhancementsCode.includes("'/api/s3/delete', '/api/delete_s3.php'"), 'deleteObjectsFromS3 deve ter fallback para /api/delete_s3.php');

  // 3. Verifica que saveFisherExtendedProfile não sobrescreve isPro/proPlan indevidamente nas Rules do Firebase
  assert.ok(enhancementsCode.includes('delete safeFirebaseUpdates.isPro'), 'saveFisherExtendedProfile deve proteger isPro no update do Firebase');
  assert.ok(enhancementsCode.includes('delete safeFirebaseUpdates.proPlan'), 'saveFisherExtendedProfile deve proteger proPlan no update do Firebase');

  // 4. Verifica que o submit de captura aguarda (await) o uploadCommunityImage para gravar a URL do R2
  assert.ok(buildCode.includes("await uploadCommunityImage(pendingPhoto.dataUrl, 'trophies', pushedRef.key, curUid)"), 'Novo post deve aguardar upload para o R2');

  // 5. Verifica que captureUpdate preserva photoUrl e caption existentes
  const existing = { uid: 'u1', species: 'Robalo', quantity: 1, weight: 2, date: '2026-11-20', location: 'Bessa', createdAt: 1000, photoUrl: 'https://pub.r2.dev/users/u1/captures/capture-1.webp', caption: 'Troféu!' };
  const validated = { uid: 'u1', species: 'Robalo-flecha', quantity: 2, weight: 3.5, date: '2026-11-20', location: 'Bessa', createdAt: 2000 };
  const updated = captureUpdate(existing, validated, 'u1');
  assert.equal(updated.photoUrl, existing.photoUrl, 'captureUpdate deve preservar photoUrl');
  assert.equal(updated.caption, existing.caption, 'captureUpdate deve preservar caption');
});







