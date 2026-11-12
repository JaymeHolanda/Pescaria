import test from 'node:test';
import assert from 'node:assert/strict';

import {
  renderTournamentCard,
  renderTournamentPodium,
  renderTournamentLeaderboard,
  renderTournamentDetailsHeader,
  renderCreateTournamentModal,
  renderSubmitCatchModal,
  renderTournamentsMainView
} from '../src/preview-b/tournaments-view.js';

test('renderTournamentCard renderiza card com foto, badge ao vivo e botão de WhatsApp', () => {
  const tournament = {
    id: 'tourn-robalo-01',
    name: '1º Desafio de Robalo de Cabedelo',
    coverPhotoUrl: 'https://images.marecerta.com/covers/robalo.webp',
    whatsappLink: 'https://chat.whatsapp.com/ExemploDoGrupoRobaleiros',
    scoringType: 'length',
    targetSpecies: 'Robalo Flecha',
    startDate: '2026-11-15T06:00:00Z',
    endDate: '2026-11-17T18:00:00Z',
    participantsCount: 24,
    catchesCount: 18,
    status: 'active',
    creatorName: 'Capitão Jorge'
  };

  const html = renderTournamentCard(tournament);

  assert.ok(html.includes('1º Desafio de Robalo de Cabedelo'), 'nome do torneio');
  assert.ok(html.includes('AO VIVO'), 'badge ao vivo');
  assert.ok(html.includes('Maior Comprimento (cm na régua)'), 'critério de pontuação');
  assert.ok(html.includes('24</b> pescadores'), 'total de pescadores');
  assert.ok(html.includes('https://chat.whatsapp.com/ExemploDoGrupoRobaleiros'), 'link oficial do WhatsApp');
  assert.ok(html.includes('btn-whatsapp-tournament'), 'classe do botão de WhatsApp');
  assert.ok(html.includes('Capitão Jorge'), 'nome do organizador');
});

test('renderTournamentPodium renderiza os 3 primeiros colocados com medalhas olímpicas', () => {
  const top3 = [
    {
      fisherName: 'Henrique Costa',
      isPro: true,
      score: 72.5,
      species: 'Robalo Flecha',
      photoUrl: 'https://images.marecerta.com/catch1.webp'
    },
    {
      fisherName: 'Juliana Mar',
      isPro: true,
      score: 68.0,
      species: 'Robalo Flecha',
      photoUrl: 'https://images.marecerta.com/catch2.webp'
    },
    {
      fisherName: 'Carlos Pescador',
      isPro: false,
      score: 64.0,
      species: 'Robalo Flecha',
      photoUrl: 'https://images.marecerta.com/catch3.webp'
    }
  ];

  const html = renderTournamentPodium(top3, 'length');

  assert.ok(html.includes('podium-stage'), 'palco do pódio presente');
  assert.ok(html.includes('podium-step-1'), 'primeiro colocado');
  assert.ok(html.includes('podium-step-2'), 'segundo colocado');
  assert.ok(html.includes('podium-step-3'), 'terceiro colocado');
  assert.ok(html.includes('Henrique Costa'), 'campeão no pódio');
  assert.ok(html.includes('72.5 cm'), 'medida do campeão');
  assert.ok(html.includes('🥇'), 'medalha de ouro');
  assert.ok(html.includes('🥈'), 'medalha de prata');
  assert.ok(html.includes('🥉'), 'medalha de bronze');
});

test('renderTournamentPodium lida com lista vazia graciosamente', () => {
  const html = renderTournamentPodium([]);
  assert.ok(html.includes('Pódio em Aberto!'), 'alerta de pódio aberto');
});

test('renderTournamentLeaderboard renderiza tabela ordenada com foto auditada e horários', () => {
  const leaderboard = [
    {
      fisherName: 'Henrique Costa',
      isPro: true,
      species: 'Robalo Flecha',
      photoUrl: 'https://images.marecerta.com/trophy-audit.webp',
      score: 4.85,
      capturedAt: '2026-11-15T08:30:00Z'
    },
    {
      fisherName: 'Rafael Ponta',
      isPro: false,
      species: 'Robalo Peva',
      photoUrl: '',
      score: 3.20,
      capturedAt: '2026-11-15T09:15:00Z'
    }
  ];

  const html = renderTournamentLeaderboard(leaderboard, 'weight');

  assert.ok(html.includes('tournament-leaderboard-table'), 'tabela de classificação');
  assert.ok(html.includes('Henrique Costa'), 'primeiro lugar na tabela');
  assert.ok(html.includes('4.85 kg'), 'peso formatado');
  assert.ok(html.includes('table-trophy-thumb'), 'thumbnail da foto auditada');
  assert.ok(html.includes('audit-check-icon'), 'ícone de verificação');
});

test('renderTournamentDetailsHeader inclui guardrail jurídico e botão do WhatsApp', () => {
  const tournament = {
    id: 't-123',
    name: 'Copa de Surfcasting da Paraíba',
    coverPhotoUrl: '',
    whatsappLink: 'https://chat.whatsapp.com/CopaSurfcastingPB',
    scoringType: 'weight',
    startDate: '2026-11-20T05:00:00Z',
    endDate: '2026-11-22T17:00:00Z',
    participantsCount: 45
  };

  const html = renderTournamentDetailsHeader(tournament);

  assert.ok(html.includes('Copa de Surfcasting da Paraíba'), 'título do hero');
  assert.ok(html.includes('Não possuímos chat interno'), 'guardrail jurídico explícito');
  assert.ok(html.includes('https://chat.whatsapp.com/CopaSurfcastingPB'), 'link do WhatsApp');
  assert.ok(html.includes('btn-whatsapp-large'), 'botão grande do WhatsApp');
  assert.ok(html.includes('btnOpenSubmitCatchModal'), 'botão de enviar captura');
});

test('renderCreateTournamentModal e renderSubmitCatchModal geram formulários auditáveis', () => {
  const createModalHtml = renderCreateTournamentModal();
  assert.ok(createModalHtml.includes('modalCreateTournament'), 'id do modal de criação');
  assert.ok(createModalHtml.includes('inputTournWhatsapp'), 'campo obrigatório do link de WhatsApp');
  assert.ok(createModalHtml.includes('Diretriz de Conformidade'), 'aviso de conformidade jurídica');

  const submitModalHtml = renderSubmitCatchModal({
    id: 't-456',
    name: 'Torneio do Pampo',
    scoringType: 'length',
    targetSpecies: 'Pampo'
  });
  assert.ok(submitModalHtml.includes('modalSubmitCatch'), 'id do modal de envio');
  assert.ok(submitModalHtml.includes('Foto do Peixe na Régua ou Balança Digital'), 'exigência de comprovação');
  assert.ok(submitModalHtml.includes('inputCatchMeasure'), 'campo de medida');
});

test('renderTournamentsMainView monta a tela completa com lista e modo de detalhe', () => {
  const viewHtml = renderTournamentsMainView({
    activeTournaments: [
      {
        id: 'tourn-1',
        name: 'Torneio Amigos do Mangue',
        whatsappLink: 'https://chat.whatsapp.com/AmigosDoMangue',
        scoringType: 'weight'
      }
    ]
  });

  assert.ok(viewHtml.includes('tournaments-main-container'), 'container principal');
  assert.ok(viewHtml.includes('Torneios Privados entre Amigos'), 'título da aba');
  assert.ok(viewHtml.includes('Torneio Amigos do Mangue'), 'card do torneio renderizado');
  assert.ok(viewHtml.includes('btnOpenCreateTournament'), 'botão de criar torneio');
});
