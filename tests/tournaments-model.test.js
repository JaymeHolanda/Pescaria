import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SCORING_TYPES,
  TOURNAMENT_STATUS,
  TOURNAMENT_RETENTION_DAYS,
  validateWhatsAppLink,
  generateEntryCode,
  createTournamentRecord,
  validateTournamentCatch,
  calculateTournamentLeaderboard,
  isTournamentExpiredForPurge,
  extractTournamentMediaUrls,
  filterVisibleTournaments,
  TournamentsStorage
} from '../src/tournaments-model.js';

describe('Tournaments Model & Guardrail Jurídico (Sem Chat Interno)', () => {
  it('valida estritamente links oficiais do WhatsApp e rejeita links suspeitos', () => {
    assert.equal(validateWhatsAppLink('https://chat.whatsapp.com/ABC123xyz_98'), true);
    assert.equal(validateWhatsAppLink('https://wa.me/5583999998888'), true);
    assert.equal(validateWhatsAppLink('https://api.whatsapp.com/send?phone=5583999998888'), true);

    // Links inválidos ou tentativas de bypass
    assert.equal(validateWhatsAppLink('http://chat.whatsapp.com/insecure'), false);
    assert.equal(validateWhatsAppLink('https://telegram.me/grupo'), false);
    assert.equal(validateWhatsAppLink('javascript:alert(1)'), false);
    assert.equal(validateWhatsAppLink(''), false);
    assert.equal(validateWhatsAppLink(null), false);
  });

  it('gera código de entrada de 6 caracteres alfanuméricos sem caracteres confusos', () => {
    const code = generateEntryCode();
    assert.equal(code.length, 6);
    assert.match(code, /^[A-Z0-9]{6}$/);
  });

  it('cria torneio privado com guardrail de WhatsApp e sem campo de chat', () => {
    const now = Date.now();
    const tournament = createTournamentRecord({
      name: '1º Torneio de Robalo dos Amigos de Cabedelo',
      whatsappLink: 'https://chat.whatsapp.com/L1nkD0GrUp0Of1c1al',
      scoringType: SCORING_TYPES.WEIGHT,
      targetSpecies: 'Robalo Flecha',
      startDate: new Date(now - 1000).toISOString(),
      endDate: new Date(now + 86400000).toISOString(),
      description: 'Pescaria na foz do rio. Fotos na balança!'
    }, 'user_organizador_1', 'Capitão Silva');

    assert.ok(tournament.id.startsWith('tourn_'));
    assert.equal(tournament.name, '1º Torneio de Robalo dos Amigos de Cabedelo');
    assert.equal(tournament.whatsappLink, 'https://chat.whatsapp.com/L1nkD0GrUp0Of1c1al');
    assert.equal(tournament.targetSpecies, 'Robalo Flecha');
    assert.equal(tournament.status, TOURNAMENT_STATUS.ACTIVE);
    assert.ok(tournament.participants.user_organizador_1);
    assert.equal(tournament.participants.user_organizador_1.isCreator, true);

    // Guardrail Jurídico: Não há coleções de chat, messages ou fóruns
    assert.equal(tournament.messages, undefined);
    assert.equal(tournament.chat, undefined);
  });

  it('rejeita criação de torneio com link de whatsapp inválido ou datas incorretas', () => {
    assert.throws(() => {
      createTournamentRecord({
        name: 'Torneio Inválido',
        whatsappLink: 'https://meusite.com/chat-ilegal'
      }, 'user_1');
    }, /link válido de Grupo de WhatsApp/);

    assert.throws(() => {
      createTournamentRecord({
        name: 'Data Errada',
        whatsappLink: 'https://chat.whatsapp.com/Valido123',
        startDate: '2026-12-31',
        endDate: '2026-01-01'
      }, 'user_1');
    }, /data de término deve ser posterior/);
  });

  it('valida envio de captura exigindo foto, espécie-alvo e peso/tamanho', () => {
    const tournament = createTournamentRecord({
      name: 'Copa Robalo 2026',
      whatsappLink: 'https://chat.whatsapp.com/GrupoCopa2026',
      scoringType: SCORING_TYPES.WEIGHT,
      targetSpecies: 'Robalo'
    }, 'creator_1');

    // Sucesso com peso e foto
    const validCatch = validateTournamentCatch({
      tournament,
      species: 'Robalo Flecha',
      weight: 3.45,
      photoUrl: 'https://s3.horadamare.com.br/fotos/robalo_3kg.webp'
    }, 'pescador_ze', 'Zé do Mangue');

    assert.equal(validCatch.weight, 3.45);
    assert.equal(validCatch.verified, true);

    // Falha sem foto
    assert.throws(() => {
      validateTournamentCatch({
        tournament,
        species: 'Robalo Flecha',
        weight: 2.1
      }, 'user_x');
    }, /foto do troféu é obrigatória/);

    // Falha com espécie incompatível com o torneio
    assert.throws(() => {
      validateTournamentCatch({
        tournament,
        species: 'Baiacu',
        weight: 1.5,
        photoUrl: 'https://foto.com/peixe.webp'
      }, 'user_x');
    }, /aceita apenas capturas da espécie-alvo: Robalo/);
  });

  it('calcula o leaderboard com pódio e critério de desempate por quem fisgou primeiro', () => {
    const tournament = createTournamentRecord({
      name: 'Desafio do Maior Pampo',
      whatsappLink: 'https://chat.whatsapp.com/DesafioPampo2026',
      scoringType: SCORING_TYPES.WEIGHT
    }, 'creator_1');

    tournament.catches = [
      { id: 'c1', uid: 'user_a', userName: 'Beto Surf', weight: 2.10, caughtAt: 1000 },
      { id: 'c2', uid: 'user_b', userName: 'Carlos Praia', weight: 2.80, caughtAt: 2000 },
      // Empate no peso entre User C e User D: User C pegou às 1500 e User D às 3000
      { id: 'c3', uid: 'user_c', userName: 'Diego Anzol', weight: 3.50, caughtAt: 1500 },
      { id: 'c4', uid: 'user_d', userName: 'Eduardo Vara', weight: 3.50, caughtAt: 3000 }
    ];

    const leaderboard = calculateTournamentLeaderboard(tournament);

    assert.equal(leaderboard.length, 5);
    // 1º Lugar: Diego Anzol (3.50 kg às 1500)
    assert.equal(leaderboard[0].userName, 'Diego Anzol');
    assert.equal(leaderboard[0].rank, 1);
    assert.equal(leaderboard[0].podiumBadge, '🥇 Campeão');

    // 2º Lugar: Eduardo Vara (3.50 kg às 3000 - critério de desempate)
    assert.equal(leaderboard[1].userName, 'Eduardo Vara');
    assert.equal(leaderboard[1].rank, 2);
    assert.equal(leaderboard[1].podiumBadge, '🥈 Vice-Campeão');

    // 3º Lugar: Carlos Praia (2.80 kg)
    assert.equal(leaderboard[2].userName, 'Carlos Praia');
    assert.equal(leaderboard[2].rank, 3);
    assert.equal(leaderboard[2].podiumBadge, '🥉 3º Lugar');

    // 4º Lugar: Beto Surf (2.10 kg)
    assert.equal(leaderboard[3].userName, 'Beto Surf');
    assert.equal(leaderboard[3].rank, 4);
    assert.equal(leaderboard[3].podiumBadge, null);

    // 5º Lugar: Organizador (sem capturas, score 0)
    assert.equal(leaderboard[4].userName, 'Organizador');
    assert.equal(leaderboard[4].rank, 5);
    assert.equal(leaderboard[4].score, 0);
  });

  it('permite entrar no torneio por código e lista torneios do usuário', async () => {
    const storage = new TournamentsStorage();
    const tournament = createTournamentRecord({
      name: 'Torneio Noturno de Corvina',
      whatsappLink: 'https://chat.whatsapp.com/CorvinaNoturna'
    }, 'organizador_1', 'Mestre Linha');

    await storage.saveTournament(tournament);

    // Amigo entra pelo código de convite
    const joined = await storage.joinTournament(tournament.entryCode, 'amigo_pescador', 'Pedro');
    assert.ok(joined.participants.amigo_pescador);
    assert.equal(joined.participants.amigo_pescador.name, 'Pedro');

    const myList = await storage.listTournaments('amigo_pescador');
    assert.equal(myList.length, 1);
    assert.equal(myList[0].name, 'Torneio Noturno de Corvina');
  });

  it('expira torneios encerrados após 7 dias e extrai exclusivamente fotos vinculadas ao torneio no R2', () => {
    const DAY = 86400000;
    const now = new Date('2026-12-10T12:00:00Z').getTime();

    const activeTourn = { id: 't-ativo', name: 'Ativo', endTimestamp: now + 2 * DAY };
    const ended6DaysAgo = { id: 't-6d', name: 'Encerrado 6d', endTimestamp: now - 6 * DAY };
    const ended8DaysAgo = {
      id: 't-8d',
      name: 'Encerrado 8d',
      endTimestamp: now - 8 * DAY,
      coverPhotoUrl: 'https://r2.horadamare.com.br/tournaments/cover-8d.webp',
      leaderboard: [{ photoUrl: 'tournaments/catch-1.webp' }],
      pendingCatches: [{ photoUrl: 'https://horadamare.com.br/api/s3/image?key=tournaments/catch-2.webp' }]
    };
    const defaultCoverTourn = {
      id: 't-default',
      name: 'Capa Padrão',
      endTimestamp: now - 9 * DAY,
      coverPhotoUrl: './assets/tournament-default-cover.jpg',
      leaderboard: [{ photoUrl: 'data:image/png;base64,AAA' }]
    };

    assert.equal(TOURNAMENT_RETENTION_DAYS, 7);
    assert.equal(isTournamentExpiredForPurge(activeTourn, now), false);
    assert.equal(isTournamentExpiredForPurge(ended6DaysAgo, now), false);
    assert.equal(isTournamentExpiredForPurge(ended8DaysAgo, now), true);

    const { visible, expired } = filterVisibleTournaments([activeTourn, ended6DaysAgo, ended8DaysAgo, defaultCoverTourn], now);
    assert.deepEqual(visible.map(t => t.id), ['t-ativo', 't-6d']);
    assert.deepEqual(expired.map(t => t.id), ['t-8d', 't-default']);

    const media8d = extractTournamentMediaUrls(ended8DaysAgo);
    assert.equal(media8d.length, 3);
    assert.ok(media8d.includes('https://r2.horadamare.com.br/tournaments/cover-8d.webp'));
    assert.ok(media8d.includes('tournaments/catch-1.webp'));

    const mediaDefault = extractTournamentMediaUrls(defaultCoverTourn);
    assert.deepEqual(mediaDefault, []);
  });
});
