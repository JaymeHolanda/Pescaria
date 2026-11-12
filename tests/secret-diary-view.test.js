import test from 'node:test';
import assert from 'node:assert/strict';

import {
  renderTelemetryBadges,
  renderSecretDiaryCard,
  renderFishingPatternWidget,
  renderSecretDiaryHeaderBar,
  renderFloatingCatchButton,
  renderEmptyDiaryState,
  renderSecretDiaryModal,
  renderSecretDiaryView
} from '../src/preview-b/secret-diary-view.js';

test('renderTelemetryBadges gera badges táteis com maré, vento, barômetro e lua', () => {
  const telemetry = {
    tideHeightM: 0.45,
    tidePhase: 'enchente_inicial',
    tideTrend: 'subindo',
    windKmh: 12,
    windDir: 'Terral (SW)',
    pressureHpa: 1013,
    pressureTrend: 'estavel',
    moonPhase: 'Crescente',
    moonIllumination: 55,
    solunarRating: 'Excelente (Major Period)'
  };

  const html = renderTelemetryBadges(telemetry, { bait: 'Camarão Vivo', rig: 'Jighead 14g' });

  assert.ok(html.includes('diary-telemetry-grid'), 'deve conter o grid de telemetria');
  assert.ok(html.includes('0.5m'), 'altura arredondada formatada');
  assert.ok(html.includes('Início de Enchente'), 'label formatada da maré');
  assert.ok(html.includes('12 km/h · Terral (SW)'), 'vento formatado');
  assert.ok(html.includes('1013 hPa'), 'pressão formatada');
  assert.ok(html.includes('Crescente (55%)'), 'lua e percentual formatados');
  assert.ok(html.includes('Camarão Vivo · Jighead 14g'), 'isca e montagem combinadas');
  assert.ok(html.includes('Excelente (Major Period)'), 'avaliação solunar presente');
});

test('renderSecretDiaryCard renderiza fita de sigilo 100% privado, foto e status offline-first', () => {
  const catchItem = {
    id: 'diary-trophy-42',
    species: 'Robalo Flecha',
    weightKg: 3.45,
    lengthCm: 64,
    photoUrl: 'https://images.marecerta.com/trophy42.webp',
    capturedAt: '2026-11-12T06:30:00Z',
    locationName: 'Pesqueiro da Laje Fossa',
    secretNotes: 'Bateu no estofo da maré baixa rente à pedra.',
    bait: 'Camarão Vivo',
    rig: 'Jighead 12g',
    telemetry: {
      tideHeightM: 0.3,
      tidePhase: 'estofo_baixa',
      tideTrend: 'estavel',
      windKmh: 8,
      windDir: 'Terral',
      pressureHpa: 1015,
      moonPhase: 'Nova',
      moonIllumination: 4
    },
    syncStatus: 'pending_sync',
    isPrivate: true
  };

  const html = renderSecretDiaryCard(catchItem);

  assert.ok(html.includes('100% PRIVADO &amp; SIGILOSO'), 'fita de privacidade deve estar presente');
  assert.ok(html.includes('Robalo Flecha'), 'nome da espécie');
  assert.ok(html.includes('3.45 kg'), 'peso com 2 casas');
  assert.ok(html.includes('64 cm'), 'comprimento');
  assert.ok(html.includes('Pesqueiro da Laje Fossa'), 'nome do ponto');
  assert.ok(html.includes('Coordenadas GPS Ocultas'), 'garantia de proteção de coordenadas');
  assert.ok(html.includes('status-pending'), 'classe de sincronização pendente');
  assert.ok(html.includes('Salvo no celular (Sincroniza ao conectar 4G)'), 'label offline-first');
  assert.ok(html.includes('Dica de Campo:'), 'dica tática automática de campo para Robalo');
});

test('renderFishingPatternWidget renderiza estado vazio e estado rico de retenção', () => {
  const emptyHtml = renderFishingPatternWidget({ totalCatches: 0 });
  assert.ok(emptyHtml.includes('empty-pattern'), 'deve exibir card de padrão vazio');
  assert.ok(emptyHtml.includes('Registre seus primeiros troféus'), 'mensagem amigável');

  const richHtml = renderFishingPatternWidget({
    totalCatches: 12,
    topSpeciesName: 'Pampo Real',
    narrative: '82% dos seus exemplares bateram em maré viva com vento terral.',
    dominantTide: { label: 'Início de Enchente', pct: 82 },
    dominantWind: { label: 'Vento Terral (SW)', pct: 70 },
    moonBreakdown: { sizigiaPct: 85, quadraturaPct: 15 },
    topBait: { name: 'Tatuíra fresca', pct: 80 }
  });

  assert.ok(richHtml.includes('Pampo Real'), 'espécie principal');
  assert.ok(richHtml.includes('82% dos seus exemplares bateram'), 'narrativa de retenção');
  assert.ok(richHtml.includes('Início de Enchente'), 'maré mais produtiva');
  assert.ok(richHtml.includes('Tatuíra fresca'), 'isca campeã');
  assert.ok(richHtml.includes('Maré de Sizígia (Maré Viva)'), 'análise lunar');
});

test('renderSecretDiaryHeaderBar e renderFloatingCatchButton geram controles de ação', () => {
  const headerHtml = renderSecretDiaryHeaderBar({
    totalCatches: 8,
    activeSpeciesFilter: 'Robalo Flecha',
    speciesList: ['Robalo Flecha', 'Pampo', 'Betara']
  });

  assert.ok(headerHtml.includes('Diário Secreto de Capturas'), 'título do cabeçalho');
  assert.ok(headerHtml.includes('btnRegisterSecretCatch'), 'botão de registrar troféu');
  assert.ok(headerHtml.includes('Todas as Espécies (8)'), 'total de capturas no filtro');
  assert.ok(headerHtml.includes('selected>'), 'opção ativa selecionada');

  const fabHtml = renderFloatingCatchButton();
  assert.ok(fabHtml.includes('diary-floating-btn'), 'classe do FAB');
  assert.ok(fabHtml.includes('Offline-First'), 'selo offline-first no botão');
});

test('renderEmptyDiaryState e renderSecretDiaryModal geram formulário seguro e preventivo', () => {
  const emptyStateHtml = renderEmptyDiaryState();
  assert.ok(emptyStateHtml.includes('diary-empty-state'), 'container do estado vazio');
  assert.ok(emptyStateHtml.includes('100% Sigiloso'), 'diferencial de sigilo');

  const modalHtml = renderSecretDiaryModal({
    tideHeightM: 0.6,
    tidePhase: 'Enchente',
    windKmh: 9,
    windDir: 'Terral',
    pressureHpa: 1016,
    moonPhase: 'Nova',
    locationName: 'Ponta de Campina'
  });

  assert.ok(modalHtml.includes('modalSecretDiary'), 'id do modal');
  assert.ok(modalHtml.includes('Condições Ambientais Carimbadas Agora:'), 'pré-visualização do carimbo');
  assert.ok(modalHtml.includes('inputDiaryPhoto'), 'input de captura da câmera/foto');
  assert.ok(modalHtml.includes('diarySpeciesInput'), 'campo de espécie');
  assert.ok(modalHtml.includes('Ponta de Campina'), 'localidade pré-preenchida');
  assert.ok(modalHtml.includes('Protegido por Criptografia'), 'garantia de segurança');
});

test('renderSecretDiaryView monta a visualização unificada completa', () => {
  const viewHtml = renderSecretDiaryView({
    catches: [
      {
        id: 'c-1',
        species: 'Pampo',
        weightKg: 1.2,
        lengthCm: 38,
        capturedAt: '2026-11-12T07:00:00Z',
        locationName: 'Praia do Bessa (Valão Secreto)',
        telemetry: { tideHeightM: 0.5, tidePhase: 'enchente_inicial' }
      }
    ],
    activeSpeciesFilter: 'all'
  });

  assert.ok(viewHtml.includes('secret-diary-container'), 'container principal');
  assert.ok(viewHtml.includes('diary-header-bar'), 'cabeçalho presente');
  assert.ok(viewHtml.includes('diary-pattern-widget'), 'widget de padrão presente');
  assert.ok(viewHtml.includes('Praia do Bessa (Valão Secreto)'), 'card de captura presente');
  assert.ok(viewHtml.includes('diary-floating-btn'), 'botão flutuante presente');
});
