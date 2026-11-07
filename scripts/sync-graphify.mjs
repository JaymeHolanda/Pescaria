import { DatabaseSync } from 'node:sqlite';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

mkdirSync('graphify-out', { recursive: true });

const db = new DatabaseSync('.codegraph/codegraph.db');
const rawNodes = db.prepare('SELECT * FROM nodes').all();
const rawEdges = db.prepare('SELECT * FROM edges').all();

// Agrupamento por comunidade
const communitiesMap = new Map();
function getCommunity(filePath) {
  if (!filePath) return 'root';
  const parts = filePath.replace(/\\/g, '/').split('/');
  return parts.length > 1 ? parts[0] : 'root';
}

const degrees = new Map();
for (const e of rawEdges) {
  degrees.set(e.source, (degrees.get(e.source) || 0) + 1);
  degrees.set(e.target, (degrees.get(e.target) || 0) + 1);
}

const nodes = rawNodes.map(n => {
  const comm = getCommunity(n.file_path);
  if (!communitiesMap.has(comm)) {
    communitiesMap.set(comm, communitiesMap.size);
  }
  return {
    id: n.id,
    label: n.name || n.id,
    kind: n.kind,
    filePath: n.file_path,
    community: communitiesMap.get(comm),
    communityName: comm,
    degree: degrees.get(n.id) || 0
  };
});

const edges = rawEdges.map(e => ({
  source: e.source,
  target: e.target,
  kind: e.kind
}));

const graphData = {
  version: '2.0.0',
  generatedAt: new Date().toISOString(),
  stats: {
    totalNodes: nodes.length,
    totalEdges: edges.length,
    totalCommunities: communitiesMap.size
  },
  communities: Array.from(communitiesMap.entries()).map(([name, id]) => ({ id, name })),
  nodes,
  edges
};

// 1. graph.json
writeFileSync('graphify-out/graph.json', JSON.stringify(graphData, null, 2), 'utf8');

// 2. GRAPH_REPORT.md
const topGodNodes = [...nodes].sort((a, b) => b.degree - a.degree).slice(0, 10);
const report = `# Relatório de Grafo de Conhecimento · Maré Certa

- **Total de Nós (Símbolos e Módulos):** ${nodes.length}
- **Total de Conexões (Chamadas e Relações):** ${edges.length}
- **Comunidades de Código:** ${communitiesMap.size}

### Comunidades do Sistema:
${Array.from(communitiesMap.entries()).map(([name, id]) => `- **Comunidade ${id} (${name})**`).join('\n')}

### God Nodes (Nós com Maior Impacto e Centralidade):
${topGodNodes.map(n => `- **${n.label}** (${n.kind} em \`${n.filePath}\`) — ${n.degree} conexões`).join('\n')}
`;
writeFileSync('graphify-out/GRAPH_REPORT.md', report, 'utf8');

// 3. graph.html (Vis.js interativo)
const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>Maré Certa · Grafo de Arquitetura (Graphify)</title>
  <script src="https://unpkg.com/vis-network/standalone/umd/vis-network.min.js"></script>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0c1524; color: #e2e8f0; display: flex; flex-direction: column; height: 100vh; overflow: hidden; }
    header { padding: 12px 20px; background: #132238; border-bottom: 1px solid #1e3a5f; display: flex; align-items: center; justify-content: space-between; }
    h1 { margin: 0; font-size: 1.1rem; display: flex; align-items: center; gap: 8px; color: #4de1c1; }
    .meta { font-size: 0.85rem; color: #94a3b8; }
    #network { flex: 1; width: 100%; height: 100%; }
    .controls { display: flex; gap: 10px; align-items: center; }
    input { background: #0c1524; border: 1px solid #2d4a77; color: #fff; padding: 6px 12px; border-radius: 6px; font-size: 0.85rem; }
  </style>
</head>
<body>
  <header>
    <h1>🕸️ Maré Certa · Grafo de Arquitetura & Dependências</h1>
    <div class="controls">
      <input type="text" id="search" placeholder="Filtrar nó ou arquivo..." />
      <div class="meta">Nós: <b>${nodes.length}</b> | Arestas: <b>${edges.length}</b></div>
    </div>
  </header>
  <div id="network"></div>
  <script>
    const data = ${JSON.stringify(graphData)};
    const colors = ['#4de1c1', '#38bdf8', '#818cf8', '#f472b6', '#fbbf24', '#34d399', '#f87171'];
    const visNodes = new vis.DataSet(data.nodes.map(n => ({
      id: n.id,
      label: n.label,
      title: n.label + ' (' + n.kind + ')<br>' + (n.filePath || ''),
      color: colors[n.community % colors.length],
      value: Math.max(2, Math.sqrt(n.degree) * 4)
    })));
    const visEdges = new vis.DataSet(data.edges.map(e => ({
      from: e.source,
      to: e.target,
      arrows: 'to',
      color: { color: 'rgba(100, 149, 237, 0.28)', highlight: '#4de1c1' }
    })));
    const container = document.getElementById('network');
    const network = new vis.Network(container, { nodes: visNodes, edges: visEdges }, {
      nodes: { shape: 'dot', font: { color: '#ffffff', size: 12 } },
      physics: { stabilization: true, barnesHut: { gravitationalConstant: -3000, springLength: 60 } },
      interaction: { hover: true, tooltipDelay: 100 }
    });
    document.getElementById('search').addEventListener('input', e => {
      const q = e.target.value.toLowerCase().trim();
      if (!q) { visNodes.forEach(n => visNodes.update({ id: n.id, hidden: false })); return; }
      visNodes.forEach(n => {
        const match = n.label.toLowerCase().includes(q) || (n.title && n.title.toLowerCase().includes(q));
        visNodes.update({ id: n.id, hidden: !match });
      });
    });
  </script>
</body>
</html>`;
writeFileSync('graphify-out/graph.html', html, 'utf8');

console.log(`✅ Graphify sincronizado com sucesso: ${nodes.length} nós, ${edges.length} arestas.`);
