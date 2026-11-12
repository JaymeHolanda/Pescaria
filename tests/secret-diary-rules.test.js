import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIDE_PHASES,
  classifyTidePhase,
  classifyWind,
  classifyMoon,
  getTacticalAdvice,
  analyzeCatchPatterns
} from '../src/secret-diary-rules.js';

test('classifyTidePhase identifica estofo de baixa quando próximo do tempo de reponto', () => {
  const result = classifyTidePhase({
    currentLevel: 0.3,
    isRising: false,
    minutesToSlack: 15,
    minDayLevel: 0.2,
    maxDayLevel: 2.2
  });
  assert.equal(result.id, 'estofo_baixa');
  assert.equal(result.isSlack, true);
});

test('classifyTidePhase identifica início de enchente no repiquete', () => {
  const result = classifyTidePhase({
    currentLevel: 0.4,
    isRising: true,
    minutesToSlack: null,
    minDayLevel: 0.2,
    maxDayLevel: 2.4
  });
  assert.equal(result.id, 'enchente_inicial');
  assert.equal(result.isSlack, false);
});

test('classifyTidePhase identifica início de vazante quando maré começa a vazar', () => {
  const result = classifyTidePhase({
    currentLevel: 2.1,
    isRising: false,
    minutesToSlack: null,
    minDayLevel: 0.2,
    maxDayLevel: 2.4
  });
  assert.equal(result.id, 'vazante_inicial');
});

test('classifyWind calcula direção cardeal e intensidade correta', () => {
  const calm = classifyWind({ speedKmh: 8, directionDeg: 45 });
  assert.equal(calm.cardinal, 'NE');
  assert.equal(calm.intensity, 'calmo');

  const ideal = classifyWind({ speedKmh: 15, directionDeg: 180 });
  assert.equal(ideal.cardinal, 'S');
  assert.equal(ideal.intensity, 'ideal');

  const strong = classifyWind({ speedKmh: 35, directionDeg: 90 });
  assert.equal(strong.cardinal, 'L');
  assert.equal(strong.intensity, 'forte');
});

test('classifyMoon detecta sizigia para lua cheia ou nova', () => {
  const cheia = classifyMoon({ phaseName: 'Lua Cheia', phasePercent: 100 });
  assert.equal(cheia.isSizigia, true);
  assert.equal(cheia.tideType, 'sizigia');

  const quarto = classifyMoon({ phaseName: 'Quarto Minguante', phasePercent: 50 });
  assert.equal(quarto.isSizigia, false);
  assert.equal(quarto.tideType, 'quadratura');
});

test('getTacticalAdvice traz conselhos autênticos para robalo e pampo', () => {
  const robalo = getTacticalAdvice('Robalo Flecha');
  assert.match(robalo.name, /Robalo/);
  assert.ok(robalo.bestTides.includes('estofo_baixa'));
  assert.ok(robalo.topBaits.some(b => b.includes('Camarão')));

  const pampo = getTacticalAdvice('Pampo');
  assert.match(pampo.name, /Pampo/);
  assert.ok(pampo.topBaits.some(b => b.includes('Corrupto')));
});

test('analyzeCatchPatterns extrai a correlação de maré e isca do pescador', () => {
  const mockCatches = [
    { species: 'Robalo', tidePhase: 'vazante_inicial', windKmh: 10, bait: 'Camarão Vivo', timestamp: '2026-11-10T06:30:00Z', moonType: 'sizigia' },
    { species: 'Robalo', tidePhase: 'vazante_inicial', windKmh: 12, bait: 'Camarão Vivo', timestamp: '2026-11-11T06:45:00Z', moonType: 'sizigia' },
    { species: 'Robalo', tidePhase: 'vazante_inicial', windKmh: 14, bait: 'Plug de Meia Água', timestamp: '2026-11-12T07:15:00Z', moonType: 'sizigia' },
    { species: 'Robalo', tidePhase: 'estofo_baixa', windKmh: 8, bait: 'Camarão Vivo', timestamp: '2026-11-13T06:00:00Z', moonType: 'quadratura' }
  ];

  const analysis = analyzeCatchPatterns(mockCatches, 'Robalo');
  assert.equal(analysis.totalCatches, 4);
  assert.equal(analysis.hasEnoughData, true);
  assert.equal(analysis.dominantTide.id, 'vazante_inicial');
  assert.equal(analysis.dominantTide.pct, 75);
  assert.equal(analysis.topBait.name, 'Camarão Vivo');
  assert.equal(analysis.topBait.pct, 75);
  assert.match(analysis.narrative, /Seu Segredo Revelado/);
});
