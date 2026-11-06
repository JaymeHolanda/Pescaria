/**
 * Maré Certa — Teste de Carga e Estresse do Backend (Mercado Pago & Assinaturas)
 * Simula múltiplos acessos concorrentes em alta velocidade (RPS, Concorrência, Latência, P95/P99)
 */

import { EventEmitter } from 'node:events';
import { Readable, Writable } from 'node:stream';
import { handleMpBackendRoutes } from '../backend-hostinger/local-server.js';

function simulateRequest({ method = 'GET', url = '/', body = null }) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();

    // Cria mock de IncomingMessage (Readable Stream)
    const req = new Readable({
      read() {
        if (body) {
          this.push(typeof body === 'string' ? body : JSON.stringify(body));
        }
        this.push(null);
      }
    });
    req.method = method;
    req.url = url;
    req.headers = {
      'content-type': 'application/json',
      host: 'localhost:4173'
    };

    // Cria mock de ServerResponse (Writable Stream)
    let resBody = '';
    const headers = {};
    const res = new EventEmitter();
    res.statusCode = 200;
    res.setHeader = (k, v) => { headers[k.toLowerCase()] = v; };
    res.getHeader = (k) => headers[k.toLowerCase()];
    res.write = (chunk) => { resBody += chunk; return true; };
    res.end = (chunk) => {
      if (chunk) resBody += chunk;
      const end = process.hrtime.bigint();
      const durationMs = Number(end - start) / 1_000_000;
      resolve({
        statusCode: res.statusCode,
        durationMs,
        success: res.statusCode >= 200 && res.statusCode < 300,
        data: resBody
      });
    };

    const handled = handleMpBackendRoutes(req, res);
    if (!handled) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not Found' }));
    }
  });
}

async function runScenario({ name, totalRequests, concurrency, requestFn }) {
  console.log(`\n🚀 Iniciando Cenário: [${name}]`);
  console.log(`   Configuração: ${totalRequests} requisições totais | Concorrência máxima: ${concurrency}`);

  const results = [];
  let completed = 0;
  const startTime = Date.now();

  async function worker(queue) {
    while (queue.length > 0) {
      const taskIndex = queue.pop();
      if (taskIndex === undefined) break;
      const res = await requestFn(taskIndex);
      results.push(res);
      completed++;
      if (completed % 100 === 0 || completed === totalRequests) {
        process.stdout.write(`\r   Progresso: ${completed}/${totalRequests} (${Math.round((completed / totalRequests) * 100)}%)`);
      }
    }
  }

  const taskQueue = Array.from({ length: totalRequests }, (_, i) => i);
  const workers = Array.from({ length: concurrency }, () => worker(taskQueue));

  await Promise.all(workers);
  const totalElapsedMs = Date.now() - startTime;
  console.log('');

  const latencies = results.map(r => r.durationMs).sort((a, b) => a - b);
  const successCount = results.filter(r => r.success).length;
  const failureCount = results.length - successCount;
  const rps = ((results.length / totalElapsedMs) * 1000).toFixed(1);

  const minLatency = latencies[0]?.toFixed(2) || '0.00';
  const maxLatency = latencies[latencies.length - 1]?.toFixed(2) || '0.00';
  const avgLatency = (latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2);
  const p50 = latencies[Math.floor(latencies.length * 0.50)]?.toFixed(2);
  const p95 = latencies[Math.floor(latencies.length * 0.95)]?.toFixed(2);
  const p99 = latencies[Math.floor(latencies.length * 0.99)]?.toFixed(2);

  console.log(`   --- Resultados do Cenário [${name}] ---`);
  console.log(`   Tempo total: ${totalElapsedMs} ms`);
  console.log(`   Throughput (RPS): ${rps} requisições/segundo`);
  console.log(`   Taxa de Sucesso: ${((successCount / totalRequests) * 100).toFixed(2)}% (${successCount} OK / ${failureCount} Erros)`);
  console.log(`   Latência (ms): Mín: ${minLatency}ms | Méd: ${avgLatency}ms | p50: ${p50}ms | p95: ${p95}ms | p99: ${p99}ms | Máx: ${maxLatency}ms`);

  return {
    name,
    totalRequests,
    concurrency,
    totalElapsedMs,
    rps: Number(rps),
    successRate: (successCount / totalRequests) * 100,
    successCount,
    failureCount,
    minLatency: Number(minLatency),
    avgLatency: Number(avgLatency),
    p50: Number(p50),
    p95: Number(p95),
    p99: Number(p99),
    maxLatency: Number(maxLatency)
  };
}

async function runAllLoadTests() {
  console.log('===============================================================');
  console.log('⚓ MARÉ CERTA — SUÍTE DE TESTE DE CARGA & ESTRESSE (NODE.JS)');
  console.log('===============================================================');

  try {
    // Cenário 1: Leitura Massiva de Assinaturas (Cache & I/O rápido)
    const report1 = await runScenario({
      name: 'GET /api/mp/vip_grants (Pescadores consultando status VIP simultâneo)',
      totalRequests: 1000,
      concurrency: 100,
      requestFn: () => simulateRequest({ method: 'GET', url: '/api/mp/vip_grants' })
    });

    // Cenário 2: Rajada de Webhooks do Mercado Pago (Disparos externos concorrentes)
    const report2 = await runScenario({
      name: 'POST /api/mp/webhook (Rajada de notificações assíncronas do Mercado Pago)',
      totalRequests: 500,
      concurrency: 50,
      requestFn: (i) => simulateRequest({
        method: 'POST',
        url: '/api/mp/webhook',
        body: {
          action: 'payment.updated',
          data: { id: `test-apro-load-${i}` },
          mockPaymentData: {
            id: `test-apro-load-${i}`,
            status: 'approved',
            status_detail: 'accredited',
            external_reference: `load_user_${i}__annual`,
            transaction_amount: 99.90
          }
        }
      })
    });

    // Cenário 3: Ativações / Aprovações de Cortesia e Pagamento Instantâneas
    const report3 = await runScenario({
      name: 'POST /api/mp/simulate_approval (Ativações concorrentes com gravação em disco)',
      totalRequests: 250,
      concurrency: 25,
      requestFn: (i) => simulateRequest({
        method: 'POST',
        url: '/api/mp/simulate_approval',
        body: {
          uid: `stress_pescador_${i}`,
          email: `stress_${i}@pescaria.com.br`,
          name: `Pescador Stress #${i}`,
          planId: i % 2 === 0 ? 'annual' : 'monthly',
          durationDays: 365
        }
      })
    });

    console.log('\n===============================================================');
    console.log('📊 RESUMO CONSOLIDADO DO TESTE DE CARGA:');
    console.log('===============================================================');
    const allReports = [report1, report2, report3];
    for (const r of allReports) {
      console.log(`• ${r.name}`);
      console.log(`  └─ Throughput: ${r.rps} req/s | Sucesso: ${r.successRate.toFixed(1)}% | Média: ${r.avgLatency}ms | p95: ${r.p95}ms | p99: ${r.p99}ms`);
    }

    const allSucceeded = allReports.every(r => r.successRate === 100);
    if (allSucceeded) {
      console.log('\n🎉 TESTE DE CARGA APROVADO COM 100% DE SUCESSO E SEM FALHAS!');
    } else {
      console.log('\n⚠️ ALERTA: Algumas requisições falharam durante o teste de estresse.');
    }
  } finally {
    console.log('✔ Teste de estresse concluído com sucesso.\n');
  }
}

runAllLoadTests().catch(err => {
  console.error('Erro fatal no teste de carga:', err);
  process.exit(1);
});
