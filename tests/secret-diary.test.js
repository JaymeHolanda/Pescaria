import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMoonPhase,
  inferTideTrend,
  stampCatchTelemetry,
  DiaryStorage,
  syncPendingCatches,
  analyzePersonalPatterns,
  compressImageToWebP
} from '../src/secret-diary-model.js';

describe('Secret Diary Engine (Offline-First & Telemetry)', () => {
  it('calcula fase da lua e iluminação com consistência astronômica', () => {
    // 2026-01-18 (Lua Nova conhecida)
    const moon = calculateMoonPhase(new Date('2026-01-18T12:00:00Z'));
    assert.ok(moon.phase);
    assert.ok(typeof moon.illumination === 'number');
    assert.ok(moon.illumination >= 0 && moon.illumination <= 100);
    assert.ok(moon.solunarBonus);
  });

  it('infere status e coeficiente de maré corretamente', () => {
    const rising = inferTideTrend({ isRising: true, height: 1.8 });
    assert.equal(rising.status, 'enchente');
    assert.equal(rising.height, 1.8);

    const falling = inferTideTrend({ isFalling: true, height: 0.9 });
    assert.equal(falling.status, 'vazante');

    const lowSlack = inferTideTrend({ height: 0.3 });
    assert.equal(lowSlack.status, 'estofo_baixa');
  });

  it('carimba telemetria completa da captura mantendo privacidade 100% estrita', () => {
    const stamped = stampCatchTelemetry({
      uid: 'user_pescador_123',
      species: 'Robalo Flecha',
      weight: 4.8,
      length: 72,
      bait: 'Camarão Vivo',
      technique: 'Mangue / Pincho',
      spot: { name: 'Ponto do Canalete Secreto', latitude: -6.97, longitude: -34.84 },
      weather: { windSpeed: 8, windDirection: 'Terral Fraco', pressure: 1016 },
      tide: { isFalling: true, height: 0.7 },
      timestamp: Date.parse('2026-11-12T06:30:00Z'),
      userNotes: 'Peixe atacou na virada da maré no fundo da galhada.'
    });

    assert.equal(stamped.uid, 'user_pescador_123');
    assert.equal(stamped.isPrivate, true);
    assert.equal(stamped.species, 'Robalo Flecha');
    assert.equal(stamped.weight, 4.8);
    assert.equal(stamped.telemetry.tide.status, 'vazante');
    assert.equal(stamped.telemetry.weather.windSpeed, 8);
    assert.equal(stamped.telemetry.weather.pressureHpa, 1016);
    assert.equal(stamped.syncStatus, 'pending');
    assert.equal(stamped.dateIso, '2026-11-12');
  });

  it('armazena capturas e gerencia fila de sincronização offline-first', async () => {
    const storage = new DiaryStorage(null); // Modo memória para teste

    const catch1 = stampCatchTelemetry({
      uid: 'pescador_42',
      species: 'Pampo Galhudo',
      weight: 1.6,
      tide: { isRising: true, height: 1.9 },
      timestamp: Date.now() - 5000
    });

    const catch2 = stampCatchTelemetry({
      uid: 'pescador_42',
      species: 'Robalo Peva',
      weight: 2.1,
      tide: { isFalling: true, height: 0.5 },
      timestamp: Date.now()
    });

    await storage.saveCatch(catch1);
    await storage.saveCatch(catch2);

    const list = await storage.getCatches('pescador_42');
    assert.equal(list.length, 2);
    // Ordenado mais recente primeiro
    assert.equal(list[0].species, 'Robalo Peva');

    const pending = await storage.getPendingSyncItems();
    assert.equal(pending.length, 2);

    // Simula sincronização com sucesso
    const syncResult = await syncPendingCatches(storage, async (item) => {
      assert.ok(item.payload.id);
      return true;
    });

    assert.equal(syncResult.synced, 2);
    const pendingAfter = await storage.getPendingSyncItems();
    assert.equal(pendingAfter.length, 0);

    const syncedList = await storage.getCatches('pescador_42');
    assert.equal(syncedList[0].syncStatus, 'synced');
  });

  it('analisa padrões secretos de pesca do usuário para retenção e lock-in', () => {
    const catches = [
      stampCatchTelemetry({ species: 'Robalo Flecha', tide: { isFalling: true, height: 0.6 } }),
      stampCatchTelemetry({ species: 'Robalo Flecha', tide: { isFalling: true, height: 0.7 } }),
      stampCatchTelemetry({ species: 'Pampo Galhudo', tide: { isRising: true, height: 1.8 } })
    ];

    const stats = analyzePersonalPatterns(catches);
    assert.equal(stats.totalCatches, 3);
    assert.equal(stats.favoriteSpecies, 'Robalo Flecha');
    assert.ok(stats.summaryText.includes('Robalo Flecha'));
    assert.ok(stats.summaryText.includes('Maré de Vazante'));
  });

  it('executa compressão WebP em modo seguro quando fora do navegador', async () => {
    const fakeBlob = { size: 1024, type: 'image/jpeg' };
    const res = await compressImageToWebP(fakeBlob);
    assert.ok(res);
    assert.equal(res.originalSize, 1024);
  });
});
