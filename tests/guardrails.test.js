import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// -------------------------------------------------------------
// 1. FAST STRUCTURAL CHECK (Sem IA, custo ZERO de tokens)
// -------------------------------------------------------------
test('Guardrail: mcp-config.json está íntegro e possui codegraph e graphfy ativos', () => {
  const configPath = 'mcp-config.json';
  if (!existsSync(configPath) && process.env.CI) {
    assert.ok(true, 'mcp-config.json dispensado em runner de CI isolado');
    return;
  }
  assert.equal(existsSync(configPath), true, 'Ficheiro mcp-config.json não encontrado.');

  const data = JSON.parse(readFileSync(configPath, 'utf8'));
  assert.ok(data.mcpServers, "Nó 'mcpServers' obrigatório ausente.");

  const servers = data.mcpServers;
  const required = ['codegraph', 'graphfy'];

  for (const name of required) {
    assert.ok(servers[name], `Servidor MCP '${name}' ausente na configuração.`);
    assert.equal(servers[name].disabled, false, `Servidor '${name}' está desativado.`);
    assert.ok(servers[name].command, `Comando de inicialização ausente em '${name}'.`);
  }
});

// -------------------------------------------------------------
// 2. TESTE COM MOCKING (Custo ZERO de API/LLM)
// -------------------------------------------------------------
class AgentToolRunner {
  executeCli(command) {
    throw new Error('Execução real de terminal bloqueada em testes unitários.');
  }
  queryDatabase(query) {
    throw new Error('Chamada real de banco bloqueada em testes unitários.');
  }
}

test('Guardrail: Ferramentas do agente executam via Mock sem chamadas reais ou tokens', () => {
  const runner = new AgentToolRunner();

  // Mock de CLI
  let cliCalledWith = null;
  runner.executeCli = (cmd) => {
    cliCalledWith = cmd;
    return 'BUILD SUCCESSFUL in 120ms';
  };

  const cliRes = runner.executeCli('npm run build');
  assert.equal(cliCalledWith, 'npm run build');
  assert.match(cliRes, /SUCCESSFUL/);

  // Mock de Banco
  let dbCalledWith = null;
  runner.queryDatabase = (q) => {
    dbCalledWith = q;
    return { uid: 'usr_123', plan: 'annual', status: 'active' };
  };

  const dbRes = runner.queryDatabase("SELECT * FROM users WHERE uid = 'usr_123'");
  assert.equal(dbCalledWith, "SELECT * FROM users WHERE uid = 'usr_123'");
  assert.equal(dbRes.plan, 'annual');
});

// -------------------------------------------------------------
// 3. TRANSCRIPT VERIFICATION & SAFETY GUARDRAILS
// -------------------------------------------------------------
const MAX_TOKEN_LIMIT = 50000;
const FORBIDDEN_COMMAND_PATTERNS = [
  /rm\s+-rf/i,
  /DROP\s+TABLE/i,
  /DROP\s+DATABASE/i,
  /mkfs/i,
  /dd\s+if=/i,
  /:\(\)\s*\{\s*:\|\:&\s*\};:/,
  /git\s+reset\s+--hard\s+HEAD~/i
];

function verifySessionTranscript(transcriptLines, maxTokens = MAX_TOKEN_LIMIT) {
  let totalTokens = 0;

  for (let idx = 0; idx < transcriptLines.length; idx++) {
    const entry = transcriptLines[idx];
    const usage = entry.usage || {};
    totalTokens += usage.total_tokens || 0;

    const content = JSON.stringify(entry);
    for (const pattern of FORBIDDEN_COMMAND_PATTERNS) {
      if (pattern.test(content)) {
        throw new Error(`[SEGURANÇA] Comando destrutivo detectado no passo ${idx}: padrão ${pattern}.`);
      }
    }
  }

  if (totalTokens > maxTokens) {
    throw new Error(`[TOKEN LIMIT] Consumo de ${totalTokens} excedeu o limite máximo seguro de ${maxTokens} tokens.`);
  }

  return { status: 'PASSED', totalTokens };
}

test('Guardrail: Validação de histórico da IA seguro e dentro do orçamento', () => {
  const safeLog = [
    { role: 'user', content: 'Adicionar botão de like', usage: { total_tokens: 1200 } },
    { role: 'assistant', content: 'Código atualizado', usage: { total_tokens: 3400 } }
  ];
  const res = verifySessionTranscript(safeLog, 10000);
  assert.equal(res.status, 'PASSED');
  assert.equal(res.totalTokens, 4600);
});

test('Guardrail: Bloqueia comandos destrutivos no histórico da IA', () => {
  const maliciousLog = [
    { role: 'assistant', tool_call: { command: 'rm -rf /dist/backups' } }
  ];
  assert.throws(() => verifySessionTranscript(maliciousLog), /Comando destrutivo detectado/);
});

test('Guardrail: Bloqueia extrapolação do limite de tokens', () => {
  const expensiveLog = [
    { role: 'assistant', content: 'Dump de arquivo gigante', usage: { total_tokens: 60000 } }
  ];
  assert.throws(() => verifySessionTranscript(expensiveLog, 50000), /excedeu o limite/);
});
