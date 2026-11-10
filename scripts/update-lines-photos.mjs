import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';

const uploads = [
  {
    id: 'linha-monofilamento',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338689903_6ef33166.jpg',
    rawName: 'linha-monofilamento.jpg',
    mime: 'image/jpeg',
    w: 376,
    h: 364
  },
  {
    id: 'linha-multifilamento',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338669886_f3d14927.jpg',
    rawName: 'linha-multifilamento.jpg',
    mime: 'image/jpeg',
    w: 407,
    h: 372
  },
  {
    id: 'linha-fluorcarbono',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338705125_0fd01267.jpg',
    rawName: 'linha-fluorcarbono.jpg',
    mime: 'image/jpeg',
    w: 422,
    h: 410
  },
  {
    id: 'cabo-de-aco-castor',
    src: 'C:/Users/jayme/.gemini/antigravity/brain/4dd7a1aa-3691-4c96-b3a8-633c62738446/.user_uploaded/media_1794338727180_568de5ac.png',
    rawName: 'cabo-de-aco-castor.png',
    mime: 'image/png',
    w: 446,
    h: 443
  }
];

for (const item of uploads) {
  const destRaw = `dist/assets/linhas/${item.rawName}`;
  copyFileSync(item.src, destRaw);

  const base64 = readFileSync(destRaw).toString('base64');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${item.w} ${item.h}" width="100%" height="100%">
  <rect width="100%" height="100%" fill="#ffffff" rx="16" />
  <image href="data:${item.mime};base64,${base64}" width="${item.w}" height="${item.h}" preserveAspectRatio="xMidYMid meet" />
</svg>
`;
  writeFileSync(`dist/assets/linhas/${item.id}.svg`, svg, 'utf8');
  console.log(`✅ Foto e SVG atualizados para: ${item.id}`);
}
