import { writeFileSync } from 'node:fs';

const lines = [
  {
    id: 'linha-monofilamento',
    name: 'Linha Monofilamento (Nylon)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="spoolRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0284c7" />
      <stop offset="50%" stop-color="#38bdf8" />
      <stop offset="100%" stop-color="#0369a1" />
    </linearGradient>
    <linearGradient id="monoLine" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#e0f2fe" />
      <stop offset="25%" stop-color="#bae6fd" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="75%" stop-color="#7dd3fc" />
      <stop offset="100%" stop-color="#38bdf8" />
    </linearGradient>
    <filter id="shadowMono" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="3" dy="6" stdDeviation="5" flood-color="#0c4a6e" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowMono)" transform="translate(45, 20)">
    <!-- Back Spool Flange -->
    <ellipse cx="115" cy="100" rx="90" ry="75" fill="#0f172a" />
    <ellipse cx="115" cy="100" rx="86" ry="71" fill="url(#spoolRim)" />
    <!-- Monofilament Line Core Winding -->
    <rect x="50" y="55" width="130" height="90" rx="14" fill="url(#monoLine)" stroke="#7dd3fc" stroke-width="1.5" />
    <!-- Line windings texture -->
    <line x1="50" y1="70" x2="180" y2="70" stroke="#0284c7" stroke-width="1" opacity="0.3" />
    <line x1="50" y1="85" x2="180" y2="85" stroke="#ffffff" stroke-width="2" opacity="0.6" />
    <line x1="50" y1="100" x2="180" y2="100" stroke="#0284c7" stroke-width="1" opacity="0.3" />
    <line x1="50" y1="115" x2="180" y2="115" stroke="#ffffff" stroke-width="2" opacity="0.6" />
    <line x1="50" y1="130" x2="180" y2="130" stroke="#0284c7" stroke-width="1" opacity="0.3" />
    <!-- Front Spool Hub & Label -->
    <ellipse cx="115" cy="100" rx="55" ry="46" fill="#1e293b" stroke="#38bdf8" stroke-width="3" />
    <circle cx="115" cy="100" r="16" fill="#ffffff" stroke="#94a3b8" stroke-width="2" />
    <!-- Label Details -->
    <text x="115" y="85" font-family="Arial, sans-serif" font-size="8.5" font-weight="bold" fill="#38bdf8" text-anchor="middle" letter-spacing="1">NYLON MONO</text>
    <text x="115" y="122" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#94a3b8" text-anchor="middle">HIGH ELASTICITY</text>
    <!-- Trailing loose line strand -->
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round" />
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" />
  </g>
</svg>`
  },
  {
    id: 'linha-multifilamento',
    name: 'Linha Multifilamento (Trançada)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="braidRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#15803d" />
      <stop offset="50%" stop-color="#4ade80" />
      <stop offset="100%" stop-color="#166534" />
    </linearGradient>
    <linearGradient id="braidLine" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#166534" />
      <stop offset="30%" stop-color="#22c55e" />
      <stop offset="50%" stop-color="#86efac" />
      <stop offset="70%" stop-color="#15803d" />
      <stop offset="100%" stop-color="#14532d" />
    </linearGradient>
    <pattern id="braidPattern" width="10" height="10" patternUnits="userSpaceOnUse">
      <path d="M0 10 L10 0 M0 0 L10 10" stroke="#14532d" stroke-width="1.8" opacity="0.4" />
      <path d="M5 0 L10 5 L5 10 L0 5 Z" fill="#4ade80" opacity="0.25" />
    </pattern>
    <filter id="shadowBraid" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="3" dy="6" stdDeviation="5" flood-color="#14532d" flood-opacity="0.25" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowBraid)" transform="translate(45, 20)">
    <!-- Back Spool Flange -->
    <ellipse cx="115" cy="100" rx="90" ry="75" fill="#0f172a" />
    <ellipse cx="115" cy="100" rx="86" ry="71" fill="url(#braidRim)" />
    <!-- Braided Line Core Winding -->
    <rect x="50" y="55" width="130" height="90" rx="14" fill="url(#braidLine)" />
    <rect x="50" y="55" width="130" height="90" rx="14" fill="url(#braidPattern)" />
    <!-- High gloss specular highlight -->
    <rect x="50" y="82" width="130" height="18" fill="#ffffff" opacity="0.28" />
    <!-- Front Spool Hub & Label -->
    <ellipse cx="115" cy="100" rx="55" ry="46" fill="#0f172a" stroke="#4ade80" stroke-width="3" />
    <circle cx="115" cy="100" r="16" fill="#ffffff" stroke="#94a3b8" stroke-width="2" />
    <!-- Label Details -->
    <text x="115" y="85" font-family="Arial, sans-serif" font-size="8" font-weight="bold" fill="#4ade80" text-anchor="middle" letter-spacing="1">BRAID 8X PE</text>
    <text x="115" y="122" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#86efac" text-anchor="middle">ZERO STRETCH</text>
    <!-- Trailing Braid strand showing woven fiber texture -->
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#22c55e" stroke-width="4" stroke-linecap="round" stroke-dasharray="4,2" />
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#86efac" stroke-width="1.5" stroke-linecap="round" />
  </g>
</svg>`
  },
  {
    id: 'linha-fluorcarbono',
    name: 'Linha Fluorcarbono (Fluorcarbon)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="fluorRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569" />
      <stop offset="40%" stop-color="#94a3b8" />
      <stop offset="70%" stop-color="#e2e8f0" />
      <stop offset="100%" stop-color="#334155" />
    </linearGradient>
    <linearGradient id="fluorLine" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#f8fafc" />
      <stop offset="20%" stop-color="#e2e8f0" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="80%" stop-color="#cbd5e1" />
      <stop offset="100%" stop-color="#94a3b8" />
    </linearGradient>
    <filter id="shadowFluor" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="3" dy="6" stdDeviation="5" flood-color="#1e293b" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowFluor)" transform="translate(45, 20)">
    <!-- Back Spool Flange (Clear Polycarbonate Style) -->
    <ellipse cx="115" cy="100" rx="90" ry="75" fill="#0f172a" />
    <ellipse cx="115" cy="100" rx="86" ry="71" fill="url(#fluorRim)" />
    <!-- 100% Fluorocarbon Crystal Core -->
    <rect x="50" y="55" width="130" height="90" rx="14" fill="url(#fluorLine)" stroke="#94a3b8" stroke-width="1.5" />
    <!-- Glassy Reflection Bands -->
    <path d="M 50 65 L 180 65 L 180 82 L 50 82 Z" fill="#ffffff" opacity="0.6" />
    <path d="M 50 115 L 180 115 L 180 128 L 50 128 Z" fill="#ffffff" opacity="0.5" />
    <line x1="50" y1="95" x2="180" y2="95" stroke="#64748b" stroke-width="1" opacity="0.4" />
    <!-- Front Hub & Hologram Gold Label -->
    <ellipse cx="115" cy="100" rx="55" ry="46" fill="#1e293b" stroke="#f59e0b" stroke-width="2.5" />
    <circle cx="115" cy="100" r="16" fill="#ffffff" stroke="#cbd5e1" stroke-width="2" />
    <!-- Label Details -->
    <text x="115" y="85" font-family="Arial, sans-serif" font-size="8" font-weight="bold" fill="#f59e0b" text-anchor="middle" letter-spacing="1">100% FLUORO</text>
    <text x="115" y="122" font-family="Arial, sans-serif" font-size="7.5" font-weight="bold" fill="#38bdf8" text-anchor="middle">LEADER INVISIBLE</text>
    <!-- Trailing pure crystal clear line -->
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" />
    <path d="M 180 85 C 205 85, 220 120, 235 110 C 245 102, 255 115, 265 105" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" />
  </g>
</svg>`
  },
  {
    id: 'cabo-de-aco-castor',
    name: 'Cabo de Aço (Castor)',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="wireMetal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155" />
      <stop offset="35%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#f8fafc" />
      <stop offset="70%" stop-color="#64748b" />
      <stop offset="100%" stop-color="#1e293b" />
    </linearGradient>
    <linearGradient id="brassSwivel" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#78350f" />
      <stop offset="40%" stop-color="#d97706" />
      <stop offset="70%" stop-color="#fde68a" />
      <stop offset="100%" stop-color="#451a03" />
    </linearGradient>
    <filter id="shadowWire" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="3" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.22" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowWire)" transform="translate(15, 20)">
    <!-- Swivel at Left (Girador de Rolamento) -->
    <circle cx="35" cy="100" r="12" fill="none" stroke="url(#brassSwivel)" stroke-width="6" />
    <circle cx="35" cy="100" r="6" fill="#ffffff" />
    <rect x="42" y="94" width="16" height="12" rx="3" fill="url(#brassSwivel)" />
    <rect x="58" y="96" width="10" height="8" rx="2" fill="url(#wireMetal)" />
    
    <!-- Crimp Sleeve 1 (Luva Prensada) -->
    <rect x="70" y="93" width="22" height="14" rx="3" fill="url(#wireMetal)" stroke="#334155" stroke-width="1.5" />
    <line x1="77" y1="94" x2="77" y2="106" stroke="#475569" stroke-width="1.5" />
    <line x1="84" y1="94" x2="84" y2="106" stroke="#475569" stroke-width="1.5" />

    <!-- Stranded Steel Wire Cable (Cabo Trançado de Aço Inox) -->
    <path d="M 92 100 
             C 120 70, 160 135, 195 95 
             C 215 72, 235 125, 255 100" 
          fill="none" stroke="url(#wireMetal)" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="3,1" />
    <path d="M 92 100 
             C 120 70, 160 135, 195 95 
             C 215 72, 235 125, 255 100" 
          fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.75" />

    <!-- Crimp Sleeve 2 (Luva Direita) -->
    <rect x="252" y="93" width="22" height="14" rx="3" fill="url(#wireMetal)" stroke="#334155" stroke-width="1.5" />
    <line x1="259" y1="94" x2="259" y2="106" stroke="#475569" stroke-width="1.5" />
    <line x1="266" y1="94" x2="266" y2="106" stroke="#475569" stroke-width="1.5" />

    <!-- Snap Lock / Grampo de Engate Rápido na Ponta -->
    <path d="M 274 100 L 290 100 C 298 100, 302 90, 296 82 C 290 75, 280 88, 280 100 L 280 114 C 280 122, 292 122, 292 112" 
          fill="none" stroke="url(#wireMetal)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
    
    <!-- Coiled wire accent for realistic leader look -->
    <circle cx="160" cy="165" r="32" fill="none" stroke="url(#wireMetal)" stroke-width="4" stroke-dasharray="8,2" opacity="0.4" />
  </g>
</svg>`
  }
];

for (const line of lines) {
  writeFileSync(`dist/assets/linhas/${line.id}.svg`, line.svg, 'utf8');
}
console.log('✅ 4 imagens SVG de linhas de pesca geradas com fundo branco em dist/assets/linhas/ com sucesso!');
