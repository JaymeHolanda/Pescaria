import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const uploads = [
  {
    id: 'anzol-maruseigo',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338176935_52e73396.png',
    png: 'dist/assets/anzois/anzol-maruseigo.png',
    w: 457,
    h: 464,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-chinu',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794340189869_4158de19.png',
    png: 'dist/assets/anzois/anzol-chinu.png',
    w: 278,
    h: 410,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-circle-hook',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338230747_7d702854.png',
    png: 'dist/assets/anzois/anzol-circle-hook.png',
    w: 436,
    h: 472,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-wide-gap',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338263981_6d68a289.png',
    png: 'dist/assets/anzois/anzol-wide-gap.png',
    w: 359,
    h: 497,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-offset',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338293418_9e5ad710.png',
    png: 'dist/assets/anzois/anzol-offset.png',
    w: 354,
    h: 498,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-garateia',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794340189864_caf403ee.png',
    png: 'dist/assets/anzois/anzol-garateia.png',
    w: 346,
    h: 479,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-baitholder',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338432959_6c029985.png',
    png: 'dist/assets/anzois/anzol-baitholder.png',
    w: 352,
    h: 505,
    bg: '#F7F7F7'
  },
  {
    id: 'anzol-oshaughnessy',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338465045_4c609e8f.png',
    png: 'dist/assets/anzois/anzol-oshaughnessy.png',
    w: 354,
    h: 497,
    bg: '#F7F7F7'
  }
];

for (const item of uploads) {
  copyFileSync(item.src, item.png);
  const base64 = readFileSync(item.png).toString('base64');
  const bg = item.bg || '#F7F7F7';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${item.w} ${item.h}" width="100%" height="100%">
  <rect width="100%" height="100%" fill="${bg}" rx="16" />
  <image href="data:image/png;base64,${base64}" width="${item.w}" height="${item.h}" preserveAspectRatio="xMidYMid meet" />
</svg>
`;
  writeFileSync(`dist/assets/anzois/${item.id}.svg`, svg, 'utf8');
  console.log(`✅ Foto e SVG atualizados para: ${item.id} (bg: ${bg})`);
}
