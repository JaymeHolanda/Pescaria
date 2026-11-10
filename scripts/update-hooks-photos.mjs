import { readFileSync, writeFileSync } from 'node:fs';

const hooks = [
  { id: 'anzol-maruseigo', file: 'dist/assets/anzois/anzol-maruseigo.png', w: 457, h: 464 },
  { id: 'anzol-chinu', file: 'dist/assets/anzois/anzol-chinu.png', w: 542, h: 513 },
  { id: 'anzol-circle-hook', file: 'dist/assets/anzois/anzol-circle-hook.png', w: 436, h: 472 },
  { id: 'anzol-wide-gap', file: 'dist/assets/anzois/anzol-wide-gap.png', w: 359, h: 497 },
  { id: 'anzol-offset', file: 'dist/assets/anzois/anzol-offset.png', w: 354, h: 498 }
];

for (const h of hooks) {
  const base64 = readFileSync(h.file).toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${h.w} ${h.h}" width="100%" height="100%">
  <rect width="100%" height="100%" fill="#ffffff" rx="16" />
  <image href="data:image/png;base64,${base64}" width="${h.w}" height="${h.h}" preserveAspectRatio="xMidYMid meet" />
</svg>
`;
  writeFileSync(`dist/assets/anzois/${h.id}.svg`, svg, 'utf8');
  console.log('✅ SVG e PNG sincronizados com foto real para:', h.id);
}
