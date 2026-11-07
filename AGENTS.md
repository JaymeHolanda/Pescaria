---
trigger: always_on
description: "Minhas diretrizes personalizadas"
---
# Regras do Projeto

* **Servidores MCP Sempre Ativos:** Sempre ao começar qualquer conversa ou interação, os servidores MCP (`graphfy` e `codegraph`) DEVEM estar ativos e operantes (`disabled: false` em `mcp-config.json` e `mcp_config.json`). O agente deve sempre utilizar o Graphfy, Caveman e codegraph para otimizar os tokens, velocidade e leitura de arquitetura.

* **Idioma:** Sempre responder e desenvolver em português.

* **GitHub & Deploy:** Nunca envie para o GitHub nem faça push remoto se eu não solicitar explicitamente.

* **Testes Automatizados:** Sempre faça os testes ao final de mudanças com `tests/test_agent_guardrails.py` ou `npm test`, porém faça os testes apenas da área que está sendo trabalhada (Código/CSS, Pagamentos, Ranking, APIs), economizando velocidade, processamento e tokens.

* **Atualização & Consulta Inteligente (CodeGraph & Graphify):**
  - **Para Desenvolvimento Rápido & Edição Cirúrgica:** Utilize o **CodeGraph (`codegraph_explore`)** como ferramenta primária antes de mexer no código, obtendo o código verbatim, funções chamadoras e raio de impacto com máxima velocidade e economia de tokens.
  - **Para Arquitetura & Módulos Macro:** Utilize o **Graphify (`query_graph` / `god_nodes`)** para entender comunidades do sistema, dependências entre módulos e visão geral de fluxo.
  - **Pós-Desenvolvimento:** Após concluir as alterações e passar nos testes, mantenha os índices e grafos do CodeGraph e Graphify atualizados.
