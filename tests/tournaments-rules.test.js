import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TOURNAMENT_SCORING_MODES,
  PODIUM_MEDALS,
  validateWhatsAppGroupLink,
  validateTournamentCatch,
  calculateTournamentLeaderboard
} from '../src/tournaments-rules.js';

test('validateWhatsAppGroupLink valida links oficiais do WhatsApp e bloqueia links inválidos', () => {
  const validLink = validateWhatsAppGroupLink('https://chat.whatsapp.com/G5t8HjK901L');
  assert.equal(validLink.isValid, true);
  assert.equal(validLink.cleanUrl, 'https://chat.whatsapp.com/G5t8HjK901L');

  const waMeLink = validateWhatsAppGroupLink('https://wa.me/5511999998888');
  assert.equal(waMeLink.isValid, true);

  const invalidLink = validateWhatsAppGroupLink('https://telegram.me/grupo_pesca');
  assert.equal(invalidLink.isValid, false);
  assert.match(invalidLink.error, /WhatsApp/);

  const emptyLink = validateWhatsAppGroupLink('');
  assert.equal(emptyLink.isValid, false);
});

test('validateTournamentCatch valida regras da modalidade Régua (comprimento)', () => {
  const tournament = {
    scoringType: 'length',
    startDate: '2026-11-01T00:00:00Z',
    endDate: '2026-11-30T23:59:59Z'
  };

  const validCatch = {
    photoUrl: 'https://example.com/peixe.jpg',
    lengthCm: 58.5,
    timestamp: '2026-11-15T10:00:00Z'
  };
  const result = validateTournamentCatch(validCatch, tournament);
  assert.equal(result.isValid, true);
  assert.equal(result.scoreValue, 58.5);

  const invalidNoPhoto = {
    lengthCm: 50,
    timestamp: '2026-11-15T10:00:00Z'
  };
  const resultNoPhoto = validateTournamentCatch(invalidNoPhoto, tournament);
  assert.equal(resultNoPhoto.isValid, false);
  assert.ok(resultNoPhoto.errors.some(e => e.includes('foto')));

  const invalidDate = {
    photoUrl: 'https://example.com/peixe.jpg',
    lengthCm: 50,
    timestamp: '2026-10-15T10:00:00Z'
  };
  const resultInvalidDate = validateTournamentCatch(invalidDate, tournament);
  assert.equal(resultInvalidDate.isValid, false);
  assert.ok(resultInvalidDate.errors.some(e => e.includes('antes do início')));
});

test('validateTournamentCatch respeita filtro de espécie-alvo', () => {
  const tournament = {
    scoringType: 'species_target',
    targetSpecies: 'Robalo',
    startDate: '2026-11-01T00:00:00Z',
    endDate: '2026-11-30T23:59:59Z'
  };

  const validRobalo = {
    species: 'Robalo Flecha',
    lengthCm: 65,
    photoUrl: 'https://example.com/robalo.jpg',
    timestamp: '2026-11-15T10:00:00Z'
  };
  assert.equal(validateTournamentCatch(validRobalo, tournament).isValid, true);

  const invalidPampo = {
    species: 'Pampo Galhudo',
    lengthCm: 45,
    photoUrl: 'https://example.com/pampo.jpg',
    timestamp: '2026-11-15T10:00:00Z'
  };
  const resultPampo = validateTournamentCatch(invalidPampo, tournament);
  assert.equal(resultPampo.isValid, false);
  assert.ok(resultPampo.errors.some(e => e.includes('Robalo')));
});

test('calculateTournamentLeaderboard ranqueia participantes e desempata por antiguidade de captura', () => {
  const tournament = {
    scoringType: 'length',
    startDate: '2026-11-01T00:00:00Z',
    endDate: '2026-11-30T23:59:59Z'
  };

  const participants = [
    { uid: 'user_1', userName: 'Tião do Robalo' },
    { uid: 'user_2', userName: 'Zezinho da Praia' },
    { uid: 'user_3', userName: 'Marcão do Costão' },
    { uid: 'user_4', userName: 'Novato' }
  ];

  // Tião e Zezinho empatam com 60cm, mas Zezinho pegou às 08:00 e Tião às 10:00
  const catches = [
    { userId: 'user_1', userName: 'Tião do Robalo', lengthCm: 60, photoUrl: 'img1.jpg', timestamp: '2026-11-15T10:00:00Z' },
    { userId: 'user_2', userName: 'Zezinho da Praia', lengthCm: 60, photoUrl: 'img2.jpg', timestamp: '2026-11-15T08:00:00Z' },
    { userId: 'user_3', userName: 'Marcão do Costão', lengthCm: 55, photoUrl: 'img3.jpg', timestamp: '2026-11-15T09:00:00Z' }
  ];

  const leaderboard = calculateTournamentLeaderboard(catches, tournament, participants);

  // 1º Lugar deve ser Zezinho (desempate por ter pego antes)
  assert.equal(leaderboard[0].userId, 'user_2');
  assert.equal(leaderboard[0].rank, 1);
  assert.equal(leaderboard[0].medal, '🥇');
  assert.equal(leaderboard[0].totalScore, 60);

  // 2º Lugar Tião
  assert.equal(leaderboard[1].userId, 'user_1');
  assert.equal(leaderboard[1].rank, 2);
  assert.equal(leaderboard[1].medal, '🥈');
  assert.equal(leaderboard[1].totalScore, 60);

  // 3º Lugar Marcão
  assert.equal(leaderboard[2].userId, 'user_3');
  assert.equal(leaderboard[2].rank, 3);
  assert.equal(leaderboard[2].medal, '🥉');
  assert.equal(leaderboard[2].totalScore, 55);

  // 4º Lugar Novato (sem capturas)
  assert.equal(leaderboard[3].userId, 'user_4');
  assert.equal(leaderboard[3].rank, 4);
  assert.equal(leaderboard[3].totalScore, 0);
  assert.equal(leaderboard[3].isPodium, false);
});
