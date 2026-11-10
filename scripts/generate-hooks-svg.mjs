import { writeFileSync } from 'node:fs';

const hooks = [
  {
    id: 'anzol-maruseigo',
    name: 'Anzol Maruseigo',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="metalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#475569" />
      <stop offset="35%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#f8fafc" />
      <stop offset="70%" stop-color="#64748b" />
      <stop offset="100%" stop-color="#1e293b" />
    </linearGradient>
    <filter id="shadow" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.18" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadow)" transform="translate(15, 10)">
    <!-- Eyelet -->
    <circle cx="115" cy="38" r="14" fill="none" stroke="url(#metalGrad)" stroke-width="7.5" stroke-linecap="round" />
    <circle cx="115" cy="38" r="6.5" fill="#ffffff" />
    <!-- Shank, Bend and Point -->
    <path d="M 115 45 
             L 115 135 
             C 115 185, 150 205, 185 205 
             C 215 205, 235 185, 235 155 
             L 230 115 
             L 223 124 
             L 229 116 
             L 220 135" 
          fill="none" stroke="url(#metalGrad)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Barb and Needle Point -->
    <path d="M 230 115 L 227 100 L 223 118" fill="url(#metalGrad)" />
    <!-- Highlights -->
    <path d="M 113 55 L 113 135 C 113 175, 140 198, 185 198" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.75" />
  </g>
</svg>`
  },
  {
    id: 'anzol-chinu',
    name: 'Anzol Chinu',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="chinuGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="30%" stop-color="#475569" />
      <stop offset="55%" stop-color="#cbd5e1" />
      <stop offset="80%" stop-color="#334155" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowChinu" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#000000" flood-opacity="0.22" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowChinu)" transform="translate(10, 15)">
    <!-- Eyelet -->
    <circle cx="105" cy="52" r="13" fill="none" stroke="url(#chinuGrad)" stroke-width="8.5" stroke-linecap="round" />
    <circle cx="105" cy="52" r="5.5" fill="#ffffff" />
    <!-- Short, stout shank and wide belly -->
    <path d="M 105 60 
             L 105 125 
             C 105 178, 140 200, 180 200 
             C 225 200, 245 175, 245 138 
             C 245 125, 235 110, 222 105
             L 218 116
             L 223 106
             L 215 122" 
          fill="none" stroke="url(#chinuGrad)" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Beak Point and Barb -->
    <polygon points="222,105 210,98 217,112" fill="url(#chinuGrad)" />
    <!-- Specular Highlight -->
    <path d="M 103 70 L 103 125 C 103 168, 132 192, 180 192" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-circle-hook',
    name: 'Anzol Circle Hook',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="circleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155" />
      <stop offset="35%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#f8fafc" />
      <stop offset="70%" stop-color="#64748b" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowCircle" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowCircle)" transform="translate(15, 12)">
    <!-- Eyelet -->
    <circle cx="108" cy="45" r="14" fill="none" stroke="url(#circleGrad)" stroke-width="8" />
    <circle cx="108" cy="45" r="6" fill="#ffffff" />
    <!-- Shank, Deep Circular Bend, and 90° inward hook point -->
    <path d="M 108 55 
             L 108 120 
             C 108 185, 155 208, 195 208 
             C 245 208, 260 170, 260 130 
             C 260 90, 215 82, 172 82
             L 178 90
             L 171 82
             L 182 96" 
          fill="none" stroke="url(#circleGrad)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Inward Point & Barb pointing straight to shank -->
    <polygon points="172,82 155,82 170,91" fill="url(#circleGrad)" />
    <!-- Circular Highlight -->
    <path d="M 106 65 L 106 120 C 106 175, 148 199, 195 199 C 240 199, 252 165, 252 130" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-wide-gap',
    name: 'Anzol Wide Gap',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="wideGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="35%" stop-color="#64748b" />
      <stop offset="50%" stop-color="#f1f5f9" />
      <stop offset="75%" stop-color="#475569" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowWide" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowWide)" transform="translate(10, 10)">
    <!-- Eyelet -->
    <circle cx="95" cy="42" r="13" fill="none" stroke="url(#wideGrad)" stroke-width="8" />
    <circle cx="95" cy="42" r="5" fill="#ffffff" />
    <!-- Medium Shank and Sweeping Wide Kahle Bend -->
    <path d="M 95 50 
             L 95 110 
             C 95 180, 140 210, 195 210 
             C 248 210, 268 175, 268 135 
             C 268 105, 240 85, 222 75
             L 220 86
             L 223 75
             L 215 95" 
          fill="none" stroke="url(#wideGrad)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Point and Barb -->
    <polygon points="222,75 212,65 218,80" fill="url(#wideGrad)" />
    <!-- Inner Curve Highlight -->
    <path d="M 93 60 L 93 110 C 93 170, 135 201, 195 201 C 240 201, 260 170, 260 135" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-offset',
    name: 'Anzol Offset EWG',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="offsetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155" />
      <stop offset="35%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="70%" stop-color="#64748b" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowOffset" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowOffset)" transform="translate(10, 12)">
    <!-- Eyelet -->
    <circle cx="85" cy="46" r="13" fill="none" stroke="url(#offsetGrad)" stroke-width="8" />
    <circle cx="85" cy="46" r="5" fill="#ffffff" />
    <!-- Distinctive Z-step neck (Offset) -->
    <path d="M 85 54 
             L 85 70 
             L 105 76 
             L 105 130 
             C 105 190, 150 210, 195 210 
             C 240 210, 255 175, 255 130 
             L 255 85
             L 248 94
             L 254 85
             L 246 102" 
          fill="none" stroke="url(#offsetGrad)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Weedless point aligned with eye -->
    <polygon points="255,85 255,70 249,86" fill="url(#offsetGrad)" />
    <!-- Highlight -->
    <path d="M 103 85 L 103 130 C 103 180, 145 201, 195 201 C 235 201, 247 170, 247 130" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-j-hook',
    name: 'Anzol J-Hook',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="jGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="35%" stop-color="#64748b" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="70%" stop-color="#475569" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowJ" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowJ)" transform="translate(20, 10)">
    <!-- Eyelet -->
    <circle cx="115" cy="38" r="14" fill="none" stroke="url(#jGrad)" stroke-width="8" />
    <circle cx="115" cy="38" r="6" fill="#ffffff" />
    <!-- Long Straight Shank & Strict J Bend -->
    <path d="M 115 48 
             L 115 145 
             C 115 192, 145 208, 180 208 
             C 215 208, 230 185, 230 148 
             L 230 105
             L 223 114
             L 229 105
             L 222 122" 
          fill="none" stroke="url(#jGrad)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Straight Parallel Spear Point & Barb -->
    <polygon points="230,105 230,90 224,106" fill="url(#jGrad)" />
    <!-- Highlight -->
    <path d="M 113 55 L 113 145 C 113 182, 140 200, 180 200" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-garateia',
    name: 'Garatéia Treble Hook',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="trebleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155" />
      <stop offset="35%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="70%" stop-color="#64748b" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowTreble" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.22" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowTreble)" transform="translate(10, 10)">
    <!-- Central Eyelet -->
    <circle cx="150" cy="38" r="14" fill="none" stroke="url(#trebleGrad)" stroke-width="8" />
    <circle cx="150" cy="38" r="6" fill="#ffffff" />
    <!-- Central Post/Shank -->
    <line x1="150" y1="46" x2="150" y2="158" stroke="url(#trebleGrad)" stroke-width="11" stroke-linecap="round" />
    
    <!-- Left Hook Branch -->
    <path d="M 150 150 
             C 145 185, 115 198, 88 198 
             C 65 198, 52 178, 52 145 
             L 52 110" 
          fill="none" stroke="url(#trebleGrad)" stroke-width="7.5" stroke-linecap="round" />
    <polygon points="52,110 52,95 47,112" fill="url(#trebleGrad)" />
    
    <!-- Right Hook Branch -->
    <path d="M 150 150 
             C 155 185, 185 198, 212 198 
             C 235 198, 248 178, 248 145 
             L 248 110" 
          fill="none" stroke="url(#trebleGrad)" stroke-width="7.5" stroke-linecap="round" />
    <polygon points="248,110 248,95 253,112" fill="url(#trebleGrad)" />

    <!-- Center/Front Hook Tine (Perspective) -->
    <path d="M 150 150 
             C 150 190, 160 205, 168 205
             C 176 205, 180 188, 180 160
             L 180 135" 
          fill="none" stroke="url(#trebleGrad)" stroke-width="8" stroke-linecap="round" />
    <polygon points="180,135 180,122 175,137" fill="url(#trebleGrad)" />

    <!-- Center Shank Specular Line -->
    <line x1="148" y1="52" x2="148" y2="155" stroke="#ffffff" stroke-width="2" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-baitholder',
    name: 'Anzol Baitholder',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="baitGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1e293b" />
      <stop offset="35%" stop-color="#64748b" />
      <stop offset="50%" stop-color="#ffffff" />
      <stop offset="70%" stop-color="#475569" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowBait" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.2" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowBait)" transform="translate(18, 10)">
    <!-- Eyelet -->
    <circle cx="115" cy="38" r="14" fill="none" stroke="url(#baitGrad)" stroke-width="8" />
    <circle cx="115" cy="38" r="6" fill="#ffffff" />
    <!-- Shank with 2 Reverse Slices/Barbs on back -->
    <path d="M 115 48 L 115 140 C 115 190, 145 208, 180 208 C 215 208, 232 185, 232 150 L 232 110" 
          fill="none" stroke="url(#baitGrad)" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round" />
    
    <!-- Slices / Barbs on Back of Shank (Baitholder slices) -->
    <path d="M 115 75 L 102 65 L 115 82" fill="url(#baitGrad)" stroke="url(#baitGrad)" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M 115 105 L 102 95 L 115 112" fill="url(#baitGrad)" stroke="url(#baitGrad)" stroke-width="1.5" stroke-linejoin="round" />
    
    <!-- Point and Barb -->
    <polygon points="232,110 232,95 225,112" fill="url(#baitGrad)" />
    <!-- Highlight -->
    <path d="M 113 55 L 113 140 C 113 180, 140 200, 180 200" fill="none" stroke="#ffffff" stroke-width="1.8" opacity="0.8" />
  </g>
</svg>`
  },
  {
    id: 'anzol-oshaughnessy',
    name: "Anzol O'Shaughnessy",
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="320" height="240">
  <defs>
    <linearGradient id="oshGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#334155" />
      <stop offset="30%" stop-color="#94a3b8" />
      <stop offset="50%" stop-color="#f8fafc" />
      <stop offset="75%" stop-color="#475569" />
      <stop offset="100%" stop-color="#0f172a" />
    </linearGradient>
    <filter id="shadowOsh" x="-10%" y="-10%" width="130%" height="130%">
      <feDropShadow dx="2" dy="5" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.25" />
    </filter>
  </defs>
  <rect width="320" height="240" fill="#ffffff" />
  <g filter="url(#shadowOsh)" transform="translate(18, 10)">
    <!-- Heavy Duty Forged Ring Eyelet -->
    <circle cx="115" cy="38" r="15" fill="none" stroke="url(#oshGrad)" stroke-width="9.5" />
    <circle cx="115" cy="38" r="5.5" fill="#ffffff" />
    <!-- Heavy-gauge flat forged straight shank, classic modified round bend -->
    <path d="M 115 50 
             L 115 145 
             C 115 190, 138 206, 175 206 
             C 212 206, 235 190, 235 152 
             L 235 102 
             L 226 112
             L 234 102
             L 225 122" 
          fill="none" stroke="url(#oshGrad)" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" />
    <!-- Spear Point & Razor Barb -->
    <polygon points="235,102 235,85 227,104" fill="url(#oshGrad)" />
    <!-- Forged Flat Spine Highlight -->
    <path d="M 112 55 L 112 145 C 112 182, 134 197, 175 197" fill="none" stroke="#ffffff" stroke-width="2.2" opacity="0.85" />
  </g>
</svg>`
  }
];

for (const hook of hooks) {
  writeFileSync(`dist/assets/anzois/${hook.id}.svg`, hook.svg, 'utf8');
}
console.log('✅ 9 imagens SVG de anzóis geradas com fundo branco em dist/assets/anzois/ com sucesso!');
