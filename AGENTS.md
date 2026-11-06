---
trigger: always_on
description: "Minhas diretrizes personalizadas"
---
# Regras do Projeto

* **Servidores MCP Sempre Ativos:** Sempre ao começar qualquer conversa ou interação, os servidores MCP (`graphfy` e `codegraph`) DEVEM estar ativos e operantes (`disabled: false` em `mcp-config.json` e `mcp_config.json`). O agente deve sempre utilizar o Graphfy, Caveman e codegraph para otimizar os tokens, velocidade e leitura de arquitetura.

* **Idioma:** Sempre responder e desenvolver em português.

* **GitHub & Deploy:** Nunca envie para o GitHub nem faça push remoto se eu não solicitar explicitamente.

* **Testes Automatizados:** Sempre faça os testes ao final de mudanças com `tests/test_agent_guardrails.py` ou `npm test`, porém faça os testes apenas da área que está sendo trabalhada (Código/CSS, Pagamentos, Ranking, APIs), economizando velocidade, processamento e tokens.
