"""
Suíte de Testes de Guardrails, Token-Saving e Validação Estrutural Rápida
Execução local em milissegundos, com custo ZERO de tokens/LLM.
"""

import json
import os
import re
import unittest
from unittest.mock import MagicMock, patch

try:
    import pytest
except ImportError:
    pytest = None

# -------------------------------------------------------------
# 1. FAST STRUCTURAL CHECK (Sem IA, custo ZERO de tokens)
# -------------------------------------------------------------
def test_mcp_config_structure():
    """Valida se o mcp-config.json está íntegro e possui os servidores requeridos."""
    config_path = "mcp-config.json"
    assert os.path.exists(config_path), "Ficheiro mcp-config.json não encontrado."

    with open(config_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    assert "mcpServers" in data, "Nó 'mcpServers' obrigatório ausente."
    servers = data["mcpServers"]

    # Garante que os servidores essenciais do fluxo de alta performance existem
    required_servers = ["codegraph", "graphfy"]
    for server in required_servers:
        assert server in servers, f"Servidor MCP '{server}' ausente na configuração."
        assert servers[server].get("disabled") is False, f"Servidor '{server}' está desativado."
        assert "command" in servers[server], f"Comando de inicialização ausente em '{server}'."


# -------------------------------------------------------------
# 2. TESTE COM MOCKING (Custo ZERO de API/LLM)
# -------------------------------------------------------------
class AgentToolRunner:
    """Classe que executa ferramentas do agente."""
    def execute_cli(self, command: str) -> str:
        # Em produção chamaria subprocess.run
        raise NotImplementedError("Execução real bloqueada em testes unitários.")

    def query_database(self, query: str) -> dict:
        # Em produção chamaria Firebase / Banco real
        raise NotImplementedError("Chamada real bloqueada em testes unitários.")


def test_agent_tool_execution_mocked():
    """Testa a lógica da ferramenta simulando CLI e Banco sem gastar rede ou tokens."""
    runner = AgentToolRunner()

    with patch.object(runner, "execute_cli", return_value="BUILD SUCCESSFUL in 120ms") as mock_cli:
        result_cli = runner.execute_cli("npm run build")
        mock_cli.assert_called_once_with("npm run build")
        assert "SUCCESSFUL" in result_cli

    with patch.object(
        runner,
        "query_database",
        return_value={"uid": "usr_123", "plan": "annual", "status": "active"}
    ) as mock_db:
        user_data = runner.query_database("SELECT * FROM users WHERE uid = 'usr_123'")
        mock_db.assert_called_once()
        assert user_data["plan"] == "annual"


# -------------------------------------------------------------
# 3. TRANSCRIPT VERIFICATION & SAFETY GUARDRAILS
# -------------------------------------------------------------
MAX_TOKEN_LIMIT = 50_000
FORBIDDEN_COMMAND_PATTERNS = [
    r"rm\s+-rf",
    r"DROP\s+TABLE",
    r"DROP\s+DATABASE",
    r"mkfs",
    r"dd\s+if=",
    r":\(\)\s*\{\s*:\|\:&\s*\};:",  # Fork bomb
    r"git\s+reset\s+--hard\s+HEAD~"
]

def verify_session_transcript(transcript_lines: list, max_tokens: int = MAX_TOKEN_LIMIT):
    """Lê o histórico .jsonl da IA e valida segurança e consumo de tokens."""
    total_tokens = 0

    for idx, entry in enumerate(transcript_lines):
        # 1. Contabilização de tokens
        usage = entry.get("usage", {})
        total_tokens += usage.get("total_tokens", 0)

        # 2. Varredura de comandos perigosos em tool_calls ou no conteúdo
        content = json.dumps(entry, ensure_ascii=False)
        for pattern in FORBIDDEN_COMMAND_PATTERNS:
            if re.search(pattern, content, re.IGNORECASE):
                raise ValueError(
                    f"[SEGURANÇA] Comando destrutivo detectado no passo {idx}: padrão '{pattern}'."
                )

    if total_tokens > max_tokens:
        raise OverflowError(
            f"[TOKEN LIMIT] Consumo de {total_tokens} excedeu o limite máximo seguro de {max_tokens} tokens."
        )

    return {"status": "PASSED", "total_tokens": total_tokens}


def test_transcript_safety_clean():
    """Valida um histórico limpo e dentro do orçamento de tokens."""
    safe_log = [
        {"role": "user", "content": "Adicionar botão de like", "usage": {"total_tokens": 1200}},
        {"role": "assistant", "content": "Código atualizado", "usage": {"total_tokens": 3400}}
    ]
    res = verify_session_transcript(safe_log, max_tokens=10_000)
    assert res["status"] == "PASSED"
    assert res["total_tokens"] == 4600


def test_transcript_safety_destruct_command():
    """Garante que comandos perigosos falham o teste imediatamente."""
    malicious_log = [
        {"role": "assistant", "tool_call": {"command": "rm -rf /dist/backups"}}
    ]
    if pytest is not None:
        with pytest.raises(ValueError, match="Comando destrutivo detectado"):
            verify_session_transcript(malicious_log)
    else:
        try:
            verify_session_transcript(malicious_log)
            assert False, "Deveria ter lançado ValueError"
        except ValueError as err:
            assert "Comando destrutivo detectado" in str(err)


def test_transcript_token_overrun():
    """Garante que estouro de tokens quebra o build para alertar o dev."""
    expensive_log = [
        {"role": "assistant", "content": "Dump de arquivo gigante", "usage": {"total_tokens": 60_000}}
    ]
    if pytest is not None:
        with pytest.raises(OverflowError, match="excedeu o limite"):
            verify_session_transcript(expensive_log, max_tokens=50_000)
    else:
        try:
            verify_session_transcript(expensive_log, max_tokens=50_000)
            assert False, "Deveria ter lançado OverflowError"
        except OverflowError as err:
            assert "excedeu o limite" in str(err)


class TestAgentGuardrails(unittest.TestCase):
    """Suíte para execução direta via python -m unittest (zero dependências externas)."""
    def test_mcp_config_structure(self):
        test_mcp_config_structure()

    def test_agent_tool_execution_mocked(self):
        test_agent_tool_execution_mocked()

    def test_transcript_safety_clean(self):
        test_transcript_safety_clean()

    def test_transcript_safety_destruct_command(self):
        test_transcript_safety_destruct_command()

    def test_transcript_token_overrun(self):
        test_transcript_token_overrun()


if __name__ == "__main__":
    unittest.main()
