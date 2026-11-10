import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { initTabs, TAB_NAMES } from '../src/tabs.js';

function fixture() {
  const elements = {};
  for (const name of TAB_NAMES) {
    elements[`${name}Tab`] = { attributes: {}, listeners: {}, setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(k, fn) { this.listeners[k] = fn; }, focus() { this.focused = true; } };
    elements[`${name}Panel`] = { hidden: name !== 'forecast' };
  }
  initTabs({ getElementById: id => elements[id] });
  return elements;
}
test('dicas ficam entre previsão e ranking, com apenas um painel ativo', () => {
  assert.deepEqual(TAB_NAMES, ['forecast', 'tips', 'ranking']);
  const els = fixture();
  for (const selected of TAB_NAMES) {
    els[`${selected}Tab`].listeners.click();
    for (const name of TAB_NAMES) {
      assert.equal(els[`${name}Panel`].hidden, name !== selected);
      assert.equal(els[`${name}Tab`].attributes['aria-selected'], String(name === selected));
      assert.equal(els[`${name}Tab`].tabIndex, name === selected ? 0 : -1);
    }
  }
});
test('setas, Home e End navegam as três abas e movem foco', () => {
  const els = fixture();
  for (const [from, key, to] of [['forecast', 'ArrowRight', 'tips'], ['tips', 'ArrowRight', 'ranking'], ['ranking', 'ArrowRight', 'forecast'], ['forecast', 'ArrowLeft', 'ranking'], ['tips', 'Home', 'forecast'], ['tips', 'End', 'ranking']]) {
    let prevented = false;
    els[`${from}Tab`].listeners.keydown({ key, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(els[`${to}Panel`].hidden, false);
    assert.equal(els[`${to}Tab`].focused, true);
  }
});
test('HTML local e Pages têm imagem correta e não exibem chance de captura', () => {
  for (const path of ['../dist/index.html', '../index.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(html, /catchProbability|CHANCE DE CAPTURA/);
    assert.ok(html.indexOf('id="forecastTab"') < html.indexOf('id="tipsTab"'));
    assert.ok(html.indexOf('id="tipsTab"') < html.indexOf('id="rankingTab"'));
    assert.match(html, path.includes('dist') ? /src="\.\/assets\/valoes-praia\.jpg"/ : /src="\.\/dist\/assets\/valoes-praia\.jpg"/);
    assert.match(html, /juliomarinhopesca/);
  }
});

test('aba Espécies fica entre Dicas e Ranking, separada do painel de dicas', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('id="tipsTab"') < html.indexOf('id="speciesTab"'));
  assert.ok(html.indexOf('id="speciesTab"') < html.indexOf('id="rankingTab"'));
  const tipsPanel = html.slice(html.indexOf('<main id="tipsPanel"'), html.indexOf('<main id="speciesPanel"'));
  assert.ok(tipsPanel.length > 0);
  assert.doesNotMatch(tipsPanel, /speciesCatalogGrid/);
  assert.match(html, /<main id="speciesPanel"[^>]*>[\s\S]*id="speciesCatalogGrid"/);
  assert.match(html, /id="locationLoader"/);

  const elements = {};
  for (const name of ['forecast', 'tips', 'species', 'ranking']) {
    elements[`${name}Tab`] = { attributes: {}, listeners: {}, setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(k, fn) { this.listeners[k] = fn; }, focus() { this.focused = true; } };
    elements[`${name}Panel`] = { hidden: name !== 'forecast' };
  }
  initTabs({ getElementById: id => elements[id] });
  elements.tipsTab.listeners.keydown({ key: 'ArrowRight', preventDefault() {} });
  assert.equal(elements.speciesPanel.hidden, false);
  assert.equal(elements.tipsPanel.hidden, true);
  elements.speciesTab.listeners.keydown({ key: 'ArrowRight', preventDefault() {} });
  assert.equal(elements.rankingPanel.hidden, false);
  assert.equal(elements.speciesPanel.hidden, true);
});

test('clicar na marca/ícone do Maré Certa (.brand) retorna para a home (aba forecast)', () => {
  const elements = {};
  for (const name of ['forecast', 'tips', 'species', 'ranking']) {
    elements[`${name}Tab`] = { attributes: {}, listeners: {}, setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(k, fn) { this.listeners[k] = fn; }, focus() { this.focused = true; } };
    elements[`${name}Panel`] = { hidden: name !== 'forecast' };
  }
  const brandMock = { listeners: {}, addEventListener(k, fn) { this.listeners[k] = fn; } };
  initTabs({
    getElementById: id => elements[id],
    querySelectorAll: selector => selector.includes('brand') ? [brandMock] : []
  });

  // Simula o usuário navegando para a aba Ranking
  elements.rankingTab.listeners.click();
  assert.equal(elements.rankingPanel.hidden, false);
  assert.equal(elements.forecastPanel.hidden, true);

  // Clica no ícone / marca Maré Certa no cabeçalho
  let defaultPrevented = false;
  brandMock.listeners.click({ preventDefault() { defaultPrevented = true; } });

  assert.equal(defaultPrevented, true);
  assert.equal(elements.forecastPanel.hidden, false);
  assert.equal(elements.rankingPanel.hidden, true);
  assert.equal(elements.forecastTab.attributes['aria-selected'], 'true');
});

test('entradas HTML e dependências usam versões atuais para evitar cache antigo', () => {
  const revision = file => createHash('sha256').update(readFileSync(new URL(`../dist/${file}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
  for (const path of ['../dist/index.html', '../index.html']) {
    const html = readFileSync(new URL(path, import.meta.url), 'utf8');
    const prefix = path.includes('dist') ? './' : './dist/';
    for (const file of ['styles.css', 'versao-b.css', 'app-b.js', 'tabs.js', 'ranking-b.js']) {
      assert.ok(html.includes(`"${prefix}${file}?v=${revision(file)}"`), `${path}: ${file}`);
    }
  }
  const htmlA = readFileSync(new URL('../dist/versao-a.html', import.meta.url), 'utf8');
  for (const file of ['styles.css', 'app.js', 'tabs.js', 'ranking.js']) {
    assert.ok(htmlA.includes(`"./${file}?v=${revision(file)}"`), `../dist/versao-a.html: ${file}`);
  }
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  for (const file of ['conditions.js', 'marine.js', 'tides.js']) {
    assert.ok(app.includes(`'./${file}?v=${revision(file)}'`));
  }
  const appB = readFileSync(new URL('../dist/app-b.js', import.meta.url), 'utf8');
  for (const file of ['conditions.js', 'marine-b.js', 'tides.js', 'preview-b.js']) {
    assert.ok(appB.includes(`'./${file}?v=${revision(file)}'`));
  }
});
