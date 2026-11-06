# Diretrizes e Regras do Projeto · Maré Certa

1. **Servidores MCP Sempre Ativos:** Sempre ao começar qualquer conversa ou interação, os servidores MCP (`graphfy` e `codegraph`) DEVEM estar ativos e operantes (`disabled: false` em `mcp-config.json` e `mcp_config.json`). O agente deve sempre utilizar o Graphfy, Caveman e codegraph para otimizar os tokens, velocidade e leitura de arquitetura.
2. **Idioma:** Sempre responder e desenvolver em português.
3. **GitHub & Deploy:** Nunca envie para o GitHub nem faça push remoto se o usuário não solicitar explicitamente.
4. **Testes Automatizados:** Sempre faça os testes ao final de mudanças com `tests/test_agent_guardrails.py` ou `npm test`, porém faça os testes apenas da área que está sendo solicitada (Código/CSS, Pagamentos, Ranking, APIs), economizando velocidade, processamento e tokens.
