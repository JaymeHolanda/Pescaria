import test from 'node:test';
import assert from 'node:assert/strict';

import {
  renderTournamentCard,
  renderTournamentPodium,
  renderTournamentLeaderboard,
  renderTournamentDetailsHeader,
  renderCreateTournamentModal,
  renderSubmitCatchModal,
  renderTournamentsMainView,
  renderTournamentOrganizerPanel,
  renderAuditPhotoLightboxModal,
  renderUserTournamentSubmissions
} from '../src/preview-b/tournaments-view.js';

test('renderTournamentCard renderiza card com foto, badge ao vivo e botão de WhatsApp', () => {
  const futureEnd = new Date(Date.now() + 3 * 86400000).toISOString();
  const tournament = {
    id: 'tourn-robalo-01',
    name: '1º Desafio de Robalo de Cabedelo',
    coverPhotoUrl: 'https://images.marecerta.com/covers/robalo.webp',
    whatsappLink: 'https://chat.whatsapp.com/ExemploDoGrupoRobaleiros',
    scoringType: 'length',
    targetSpecies: 'Robalo Flecha',
    startDate: '2026-11-15T06:00:00Z',
    endDate: futureEnd,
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

test('renderTournamentPodium renderiza slots mockados para preenchimento quando vazio', () => {
  const html = renderTournamentPodium([]);
  assert.ok(html.includes('podium-pillar pillar-1'), 'degrau do 1º lugar presente');
  assert.ok(html.includes('podium-pillar pillar-2'), 'degrau do 2º lugar presente');
  assert.ok(html.includes('podium-pillar pillar-3'), 'degrau do 3º lugar presente');
  assert.ok(html.includes('is-open-slot'), 'identificador de vaga em aberto');
  assert.ok(html.includes('Liderança Aberta') || html.includes('1º Lugar'), 'texto indicativo do 1º lugar aberto');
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

test('renderTournamentCard com requiresApproval exibe Solicitar Participação e status de pendente', () => {
  const tourn = {
    id: 'tourn-fechado-1',
    name: 'Bolão Fechado de Robalo',
    requiresApproval: true,
    creatorUid: 'admin-organizador',
    participants: { 'admin-organizador': { uid: 'admin-organizador' } },
    pendingRequests: [{ uid: 'user-esperando', userName: 'Pescador Ansioso' }]
  };

  // Usuário comum que ainda não solicitou
  const htmlNotRequested = renderTournamentCard(tourn, { currentUid: 'user-novo', isPro: true });
  assert.ok(htmlNotRequested.includes('Solicitar Participação'), 'botão de solicitar entrada presente');
  assert.ok(htmlNotRequested.includes('data-action="request-join-tournament"'), 'ação de solicitar');

  // Usuário que já solicitou
  const htmlPending = renderTournamentCard(tourn, { currentUid: 'user-esperando', isPro: true });
  assert.ok(htmlPending.includes('Solicitação Enviada'), 'indicação de solicitação enviada');

  // Criador ou participante aprovado vê a tabela diretamente
  const htmlCreator = renderTournamentCard(tourn, { currentUid: 'admin-organizador', isPro: true });
  assert.ok(htmlCreator.includes('Ver Tabela & Disputa'), 'organizador vê botão de ver tabela');
});

test('renderTournamentPodium e renderTournamentLeaderboard tornam pescadores clicáveis para ver perfil', () => {
  const podiumHtml = renderTournamentPodium([
    { fisherUid: 'uid-carlos', fisherName: 'Carlos Robaleiro', score: 70, photoUrl: 'https://images.marecerta.com/photo.webp' }
  ]);
  assert.ok(podiumHtml.includes('fisher-profile-trigger'), 'trigger de perfil no pódio');
  assert.ok(podiumHtml.includes('data-fisher-profile-uid="uid-carlos"'), 'uid do pescador no pódio');

  const leaderboardHtml = renderTournamentLeaderboard([
    { fisherUid: 'uid-juliana', fisherName: 'Juliana Mar', score: 68 }
  ]);
  assert.ok(leaderboardHtml.includes('fisher-profile-trigger'), 'trigger de perfil na tabela');
  assert.ok(leaderboardHtml.includes('data-fisher-profile-uid="uid-juliana"'), 'uid do pescador na tabela');
});

test('renderTournamentsMainView gera filtro dinâmico apenas com regiões que têm torneios ativos', () => {
  const viewHtml = renderTournamentsMainView({
    activeTournaments: [
      { id: 't1', name: 'Desafio Cabedelo', location: 'Cabedelo · PB' },
      { id: 't2', name: 'Desafio JP', location: 'João Pessoa · PB' }
    ]
  });

  assert.ok(viewHtml.includes('Cabedelo · PB'), 'região de Cabedelo no filtro');
  assert.ok(viewHtml.includes('João Pessoa · PB'), 'região de João Pessoa no filtro');
  // Santos e Ubatuba NÃO devem aparecer porque não há torneios lá!
  assert.ok(!viewHtml.includes('data-location="Santos · SP"'), 'Santos não deve poluir filtro vazio');
  assert.ok(!viewHtml.includes('data-location="Ubatuba · SP"'), 'Ubatuba não deve poluir filtro vazio');
});

test('renderTournamentsMainView e renderTournamentCard bloqueiam ações para conta gratuita e visitante (isPro: false)', () => {
  const tourn = {
    id: 't-free',
    name: 'Torneio Exclusivo PRO',
    location: 'Cabedelo · PB',
    whatsappLink: 'https://chat.whatsapp.com/test',
    scoringType: 'length'
  };

  const mainViewHtml = renderTournamentsMainView({
    activeTournaments: [tourn],
    isPro: false
  });

  // Botão do topo deve estar travado com PRO e cabeçalho sem texto duplicado
  assert.ok(mainViewHtml.includes('Criar Torneio (PRO)'), 'botão de criar deve indicar PRO');
  assert.ok(mainViewHtml.includes('data-pro-action="criar_torneio"'), 'gatilho do modal PRO para criar torneio');
  assert.ok(mainViewHtml.includes('Torneios Privados entre Amigos'), 'título principal deve ser exibido');
  assert.ok(!mainViewHtml.includes('Torneios Privados é um recurso do Clube Maré Certa PRO'), 'banner duplicado PRO não deve aparecer');

  // Card do torneio deve travar ranking, tabela e whatsapp
  const cardHtml = renderTournamentCard(tourn, { isPro: false });
  assert.ok(cardHtml.includes('Ver Tabela & Disputa (PRO)'), 'botão de ranking travado com PRO');
  assert.ok(cardHtml.includes('data-pro-action="torneio_ranking"'), 'gatilho do modal PRO para ver ranking');
  assert.ok(cardHtml.includes('Entrar no Grupo do WhatsApp (PRO)'), 'botão de WhatsApp travado com PRO');
  assert.ok(cardHtml.includes('data-pro-action="torneios"'), 'gatilho do modal PRO para whatsapp');
  assert.ok(cardHtml.includes('arena-whatsapp-link is-pro-locked'), 'classe is-pro-locked no link whatsapp');
});

test('renderCreateTournamentModal inclui seletor clicável de Modo de Acesso (Grupo Fechado vs Grupo Aberto)', () => {
  const html = renderCreateTournamentModal();
  assert.ok(html.includes('id="accessModeClosed"'), 'radio grupo fechado presente');
  assert.ok(html.includes('id="accessModeOpen"'), 'radio grupo aberto presente');
  assert.ok(html.includes('Grupo Fechado (Padrão)'), 'rótulo grupo fechado');
  assert.ok(html.includes('Grupo Aberto'), 'rótulo grupo aberto');
  assert.ok(html.includes('access-mode-selector'), 'container do seletor estilizado');
});

test('renderTournamentCard diferencia Grupo Fechado e Grupo Aberto no fluxo de WhatsApp, entrar e sair', () => {
  const tournClosed = {
    id: 'tourn-c1',
    name: 'Desafio Fechado Robalo',
    accessMode: 'closed',
    requiresApproval: true,
    creatorUid: 'admin-organizador',
    whatsappLink: 'https://chat.whatsapp.com/grupoFechado',
    participants: { 'admin-organizador': { uid: 'admin-organizador' } },
    pendingRequests: []
  };

  // 1. Grupo Fechado para não participante: NÃO deve exibir botão do WhatsApp
  const htmlClosedNonPart = renderTournamentCard(tournClosed, { currentUid: 'outro-user', isPro: true });
  assert.ok(htmlClosedNonPart.includes('Solicitar Participação'), 'deve exibir solicitar participação');
  assert.ok(!htmlClosedNonPart.includes('Entrar no Grupo do WhatsApp'), 'NÃO deve exibir botão de WhatsApp antes da aprovação');

  // 2. Grupo Aberto para não participante: deve exibir "Entrar no Torneio", sem botão de WhatsApp
  const tournOpen = {
    id: 'tourn-o1',
    name: 'Bolão Aberto de Surfcasting',
    accessMode: 'open',
    requiresApproval: false,
    creatorUid: 'admin-organizador',
    whatsappLink: 'https://chat.whatsapp.com/grupoAberto',
    participants: { 'admin-organizador': { uid: 'admin-organizador' } }
  };
  const htmlOpenNonPart = renderTournamentCard(tournOpen, { currentUid: 'outro-user', isPro: true });
  assert.ok(htmlOpenNonPart.includes('Entrar no Torneio'), 'deve exibir botão de entrar no torneio aberto');
  assert.ok(htmlOpenNonPart.includes('data-action="join-open-tournament"'), 'ação de entrar no torneio');
  assert.ok(!htmlOpenNonPart.includes('Entrar no Grupo do WhatsApp'), 'WhatsApp oculto até entrar no torneio');
  assert.ok(!htmlOpenNonPart.includes('Sair do Torneio'), 'não pode exibir sair se ainda não entrou');

  // 3. Grupo Aberto para participante já inscrito: deve exibir WhatsApp e botão "Sair do Torneio"
  const tournOpenWithUser = {
    ...tournOpen,
    participants: {
      'admin-organizador': { uid: 'admin-organizador' },
      'meu-uid': { uid: 'meu-uid' }
    }
  };
  const htmlOpenParticipant = renderTournamentCard(tournOpenWithUser, { currentUid: 'meu-uid', isPro: true });
  assert.ok(htmlOpenParticipant.includes('Ver Tabela & Disputa'), 'vê tabela e disputa');
  assert.ok(htmlOpenParticipant.includes('Entrar no Grupo do WhatsApp'), 'vê botão de WhatsApp');
  assert.ok(htmlOpenParticipant.includes('Sair do Torneio'), 'vê botão de sair do torneio aberto');
  assert.ok(htmlOpenParticipant.includes('data-action="leave-tournament"'), 'ação de sair do torneio');

  // 4. Pluralização correta de participantes (1 pescador vs N pescadores)
  const htmlOneFisher = renderTournamentCard({ ...tournOpen, participantsCount: 1 }, { currentUid: 'admin-organizador', isPro: true });
  assert.ok(htmlOneFisher.includes('1</b> pescador</strong>'), 'singular para 1 pescador');
});

test('cancelamento de torneio é exclusivo da visão interna para o organizador e não polui o feed de cards', () => {
  const tourn = {
    id: 'tourn-cancelar-1',
    name: 'Torneio Cancelamento Teste',
    creatorUid: 'meu-organizador-uid',
    creatorName: 'Jayme Holanda',
    accessMode: 'closed',
    requiresApproval: true,
    whatsappLink: 'https://chat.whatsapp.com/teste',
    participants: { 'meu-organizador-uid': { uid: 'meu-organizador-uid' } }
  };

  // 1. No card inicial do feed: NÃO exibe botão Cancelar Torneio (mantém visual limpo da Arena Esportiva)
  const cardHtmlCreator = renderTournamentCard(tourn, { currentUid: 'meu-organizador-uid', isPro: true });
  assert.ok(!cardHtmlCreator.includes('Cancelar Torneio'), 'card inicial não tem botão de cancelar para evitar cliques acidentais');

  // 2. No Header Hero dos detalhes do torneio: organizador possui botão de cancelar
  const heroHtml = renderTournamentDetailsHeader(tourn, { isCreator: true, isParticipant: true, isPro: true });
  assert.ok(heroHtml.includes('Cancelar Torneio'), 'hero exibe botão de cancelar para o organizador');
  assert.ok(heroHtml.includes('btn-cancel-tournament-hero'), 'classe do botão de cancelar no hero');

  // 3. No Painel de Moderação do Organizador: botão de cancelar disponível
  const panelHtml = renderTournamentOrganizerPanel(tourn, { isCreator: true });
  assert.ok(panelHtml.includes('Cancelar Torneio'), 'painel do organizador possui botão de cancelar');
  assert.ok(panelHtml.includes('data-action="cancel-tournament"'), 'ação de cancelar no painel');
});

test('renderAuditPhotoLightboxModal gera modal de inspeção e botões de zoom possuem data-action correto', () => {
  const modalHtml = renderAuditPhotoLightboxModal();
  assert.ok(modalHtml.includes('modalAuditPhotoLightbox'), 'id do modal presente');
  assert.ok(modalHtml.includes('auditLightboxImg'), 'imagem do lightbox presente');
  assert.ok(modalHtml.includes('auditLightboxMeta'), 'área de metadados da foto auditada');

  const leaderboard = [{
    fisherUid: 'u-1',
    fisherName: 'Carlos Robaleiro',
    photoUrl: 'https://images.marecerta.com/peixe-teste.jpg',
    score: 72.5,
    species: 'Robalo Flecha'
  }];
  const tableHtml = renderTournamentLeaderboard(leaderboard, 'length');
  assert.ok(tableHtml.includes('data-action="zoom-audit-photo"'), 'botão de zoom da foto na tabela');
  assert.ok(tableHtml.includes('data-photo-url="https://images.marecerta.com/peixe-teste.jpg"'), 'url da foto no data-attribute');
});

test('renderTournamentsMainView exibe chips "👑 Meus Torneios" e "🎣 Torneios Inscritos" condicionalmente', () => {
  const currentUid = 'meu-uid-organizador';
  const tournamentsList = [
    {
      id: 'tourn-meu',
      name: 'Meu Torneio Organizado',
      creatorUid: currentUid,
      location: 'Cabedelo · PB',
      participants: { [currentUid]: { uid: currentUid } }
    },
    {
      id: 'tourn-amigo',
      name: 'Torneio do Amigo que Entrei',
      creatorUid: 'outro-criador',
      location: 'João Pessoa · PB',
      participants: { [currentUid]: { uid: currentUid } }
    }
  ];

  const html = renderTournamentsMainView({
    activeTournaments: tournamentsList,
    allTournaments: tournamentsList,
    currentUid,
    isPro: true
  });

  assert.ok(html.includes('chip-my-tournaments'), 'chip "Meus Torneios" presente para quem organizou');
  assert.ok(html.includes('👑 Meus Torneios'), 'texto do chip de meus torneios');
  assert.ok(html.includes('chip-joined-tournaments'), 'chip "Torneios Inscritos" presente para torneios de outros');
  assert.ok(html.includes('🎣 Torneios Inscritos'), 'texto do chip de torneios inscritos');
});

test('renderUserTournamentSubmissions lista capturas aprovadas e pendentes com botão de deletar', () => {
  const currentUid = 'user-teste-00';
  const tournament = {
    id: 'tourn-robalo-subm',
    scoringType: 'length',
    leaderboard: [
      {
        id: 'catch-appr-1',
        fisherUid: currentUid,
        fisherName: 'teste00',
        species: 'Robalo',
        score: 3.1,
        photoUrl: 'https://images.marecerta.com/robalo.jpg',
        capturedAt: '2026-11-12T19:50:00Z'
      }
    ],
    pendingCatches: [
      {
        id: 'catch-pend-2',
        uid: currentUid,
        fisherName: 'teste00',
        species: 'Pampo',
        score: 2.4,
        photoUrl: 'https://images.marecerta.com/pampo.jpg',
        caughtAt: '2026-11-12T20:10:00Z'
      }
    ]
  };

  const html = renderUserTournamentSubmissions(tournament, { currentUid, userName: 'teste00' });

  // 1. Título e contador
  assert.ok(html.includes('Minhas Fotos Enviadas & Aprovadas'), 'título da seção');
  assert.ok(html.includes('2 envios'), 'contador de 2 envios');

  // 2. Badges de status
  assert.ok(html.includes('Aprovada no Pódio Oficial'), 'badge de captura homologada');
  assert.ok(html.includes('Aguardando Auditoria do Organizador'), 'badge de captura em análise');

  // 3. Botão de exclusão para o pescador
  assert.ok(html.includes('data-action="delete-tournament-catch"'), 'ação de exclusão de captura');
  assert.ok(html.includes('data-catch-id="catch-appr-1"'), 'id da captura aprovada');
  assert.ok(html.includes('data-catch-id="catch-pend-2"'), 'id da captura pendente');
  assert.ok(html.includes('Deletar Envio'), 'texto do botão de deletar');
});

test('renderTournamentCard não exibe badge AO VIVO quando a data do torneio já encerrou', () => {
  const pastEnd = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const html = renderTournamentCard({
    id: 't-encerrado-1',
    name: 'Desafio Cabedelo Encerrado',
    status: 'active', // mesmo se salvo como active no banco, endDate vencida força ENCERRADO
    endDate: pastEnd,
    scoringType: 'weight',
    participants: { u1: { uid: 'u1' } }
  }, { currentUid: 'u1', isPro: true });

  assert.ok(html.includes('ENCERRADO'), 'deve exibir selo ENCERRADO');
  assert.ok(!html.includes('AO VIVO'), 'NÃO deve exibir selo AO VIVO quando encerrado');
  assert.ok(html.includes('Remove em'), 'deve informar contagem para remoção automática de 7 dias');
});




