import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const SRC_LOJA_DIR = join(ROOT_DIR, 'src', 'loja');
const SRC_ASSETS_DIR = join(SRC_LOJA_DIR, 'assets');
const DIST_DIR = join(ROOT_DIR, 'dist');
const DIST_LOJA_ASSETS_DIR = join(DIST_DIR, 'assets', 'loja');

function shortSha256(filePath) {
  const content = readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha256').update(content).digest('hex').slice(0, 12);
}

function copyDirectoryRecursive(srcDir, destDir) {
  mkdirSync(destDir, { recursive: true });
  let count = 0;

  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = join(srcDir, entry.name);
    const destPath = join(destDir, entry.name);

    if (entry.isDirectory()) {
      count += copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, destPath);
      count += 1;
    }
  }

  return count;
}

function ensureRequiredSourceFiles() {
  const required = [
    join(SRC_LOJA_DIR, 'loja-app.js'),
    join(SRC_LOJA_DIR, 'loja.css'),
    join(SRC_LOJA_DIR, 'loja.html'),
    join(SRC_LOJA_DIR, '.htaccess'),
    join(SRC_LOJA_DIR, 'robots.txt'),
    join(SRC_LOJA_DIR, 'sitemap.xml')
  ];

  const missing = required.filter(file => !existsSync(file));
  if (missing.length > 0) {
    throw new Error(
      `Arquivos obrigatórios da loja ausentes:\n${missing.map(f => ` - ${f}`).join('\n')}`
    );
  }
}

async function runBuild() {
  ensureRequiredSourceFiles();

  mkdirSync(DIST_DIR, { recursive: true });
  mkdirSync(join(DIST_DIR, 'assets'), { recursive: true });

  // 1. Compilar bundle JS principal da loja com esbuild
  const distJsPath = join(DIST_DIR, 'loja.js');
  await esbuild({
    entryPoints: [join(SRC_LOJA_DIR, 'loja-app.js')],
    bundle: true,
    format: 'esm',
    minify: true,
    target: ['es2020'],
    outfile: distJsPath,
    logLevel: 'silent'
  });

  // 2. Copiar CSS da loja para dist/loja.css
  const distCssPath = join(DIST_DIR, 'loja.css');
  copyFileSync(join(SRC_LOJA_DIR, 'loja.css'), distCssPath);

  // 3. Sincronizar assets da loja em dist/assets/loja/
  // Preserva intactos arquivos existentes em dist/assets/ (como pwa-app-icon.jpg e chumbada-oficial-banner.png)
  if (existsSync(DIST_LOJA_ASSETS_DIR) && statSync(DIST_LOJA_ASSETS_DIR).isDirectory()) {
    rmSync(DIST_LOJA_ASSETS_DIR, { recursive: true, force: true });
  }
  mkdirSync(DIST_LOJA_ASSETS_DIR, { recursive: true });

  let copiedAssets = 0;
  if (existsSync(SRC_ASSETS_DIR) && statSync(SRC_ASSETS_DIR).isDirectory()) {
    copiedAssets = copyDirectoryRecursive(SRC_ASSETS_DIR, DIST_LOJA_ASSETS_DIR);
  }

  // 4. Copiar .htaccess, robots.txt e sitemap.xml para dist/ (e manter robots.txt/sitemap.xml na raiz consistentes)
  copyFileSync(join(SRC_LOJA_DIR, '.htaccess'), join(DIST_DIR, '.htaccess'));
  copyFileSync(join(SRC_LOJA_DIR, 'robots.txt'), join(DIST_DIR, 'robots.txt'));
  copyFileSync(join(SRC_LOJA_DIR, 'sitemap.xml'), join(DIST_DIR, 'sitemap.xml'));
  copyFileSync(join(SRC_LOJA_DIR, 'robots.txt'), join(ROOT_DIR, 'robots.txt'));
  copyFileSync(join(SRC_LOJA_DIR, 'sitemap.xml'), join(ROOT_DIR, 'sitemap.xml'));

  // 5. Gerar hashes curtos (12 chars) para cache-busting e gravar dist/index.html
  const cssHash = shortSha256(distCssPath);
  const jsHash = shortSha256(distJsPath);

  const rawHtml = readFileSync(join(SRC_LOJA_DIR, 'loja.html'), 'utf8');
  const distHtml = rawHtml
    .replace(
      /(href|src)="\.\/(loja\.css)(?:\?v=[a-f0-9]+)?"/g,
      (_, attr, file) => `${attr}="./${file}?v=${cssHash}"`
    )
    .replace(
      /(href|src)="\.\/(loja\.js)(?:\?v=[a-f0-9]+)?"/g,
      (_, attr, file) => `${attr}="./${file}?v=${jsHash}"`
    )
    .replace(/[ \t]+(?=\r?\n)/g, '');

  writeFileSync(join(DIST_DIR, 'index.html'), distHtml, 'utf8');

  // 6. Gerar index.html na raiz apontando para ./dist/... (padrão prepare-pages.mjs)
  const rootHtml = distHtml.replace(
    /(href|src)="\.\/(loja\.css\?v=[a-f0-9]+|loja\.js\?v=[a-f0-9]+|assets\/[^"]+)"/g,
    '$1="./dist/$2"'
  );
  writeFileSync(join(ROOT_DIR, 'index.html'), rootHtml, 'utf8');

  console.log('[build-loja] Build concluído com sucesso:');
  console.log(`  - dist/loja.js        (v=${jsHash})`);
  console.log(`  - dist/loja.css       (v=${cssHash})`);
  console.log(`  - dist/assets/loja/   (${copiedAssets} arquivo(s) copiado(s))`);
  console.log('  - dist/index.html     (subdomínio loja.horadamare.com.br)');
  console.log('  - dist/.htaccess, dist/robots.txt, dist/sitemap.xml');
  console.log('  - index.html, robots.txt, sitemap.xml (raiz da branch loja)');
}

runBuild().catch(err => {
  console.error('[build-loja] Erro ao compilar a loja:', err.message || err);
  process.exit(1);
});
