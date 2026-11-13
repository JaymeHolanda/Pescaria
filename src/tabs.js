export const TAB_NAMES = ['forecast', 'tips', 'ranking'];
// Abas opcionais só entram na navegação se existirem no HTML (a versão A não tem "Espécies").
const TAB_ORDER = ['forecast', 'tips', 'species', 'ranking', 'tournaments'];
export function initTabs(doc) {
  const get = id => doc.getElementById(id);
  const names = TAB_ORDER.filter(name => TAB_NAMES.includes(name) || (get(`${name}Tab`) && get(`${name}Panel`)));
  function select(name) {
    for (const tab of names) {
      const active = tab === name;
      get(`${tab}Tab`)?.setAttribute('aria-selected', String(active));
      if (get(`${tab}Tab`)) get(`${tab}Tab`).tabIndex = active ? 0 : -1;
      if (get(`${tab}Panel`)) get(`${tab}Panel`).hidden = !active;
    }
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('mare-certa-active-tab', name);
      }
      if (typeof window !== 'undefined') {
        if (name !== 'forecast') {
          const targetHash = name === 'tournaments' ? '#torneios' : `#${name}`;
          if (window.location.hash !== targetHash) {
            history.replaceState(null, '', `${window.location.pathname}${window.location.search}${targetHash}`);
          }
        } else if (window.location.hash) {
          history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
        }
      }
    } catch {}
  }
  if (typeof doc.querySelectorAll === 'function') {
    const brandLinks = doc.querySelectorAll('.topbar .brand, a.brand');
    brandLinks.forEach(brand => {
      brand.addEventListener('click', event => {
        if (names.includes('forecast')) {
          event.preventDefault();
          select('forecast');
          try {
            if (typeof sessionStorage !== 'undefined') {
              sessionStorage.removeItem('mare-certa-active-tab');
              sessionStorage.removeItem('mare-certa-selected-tourn-id');
            }
          } catch {}
          if (typeof window !== 'undefined') {
            if (window.location.hash) {
              try {
                history.pushState(null, '', window.location.pathname + window.location.search);
              } catch {}
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        }
      });
    });
  }

  names.forEach((name, index) => {
    get(`${name}Tab`).addEventListener('click', () => select(name));
    get(`${name}Tab`).addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const nextIndex = event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length;
      const next = names[nextIndex];
      select(next); get(`${next}Tab`).focus();
    });
  });

  if (typeof window !== 'undefined') {
    const checkUrlTab = () => {
      try {
        const hash = (window.location.hash || '').toLowerCase();
        const search = window.location.search || '';
        const params = new URLSearchParams(search);
        const tab = params.get('tab');
        if (tab === 'ranking' || hash === '#ranking' || hash === '#capturas' || hash === '#diario' || params.has('capture')) {
          if (names.includes('ranking')) select('ranking');
        } else if (tab === 'tips' || hash === '#dicas' || hash === '#tips') {
          if (names.includes('tips')) select('tips');
        } else if (tab === 'species' || hash === '#especies' || hash === '#species') {
          if (names.includes('species')) select('species');
        } else if (tab === 'tournaments' || tab === 'torneios' || hash === '#torneios' || hash === '#tournaments') {
          if (names.includes('tournaments')) select('tournaments');
        } else {
          // Persistência ao recarregar a página (F5): restaura última aba acessada ou torneio aberto
          const savedTournId = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('mare-certa-selected-tourn-id') : null;
          const savedTab = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('mare-certa-active-tab') : null;
          if (savedTournId && names.includes('tournaments')) {
            select('tournaments');
          } else if (savedTab && names.includes(savedTab)) {
            select(savedTab);
          }
        }
      } catch {}
    };
    checkUrlTab();
    window.addEventListener('hashchange', checkUrlTab);
    window.addEventListener('popstate', checkUrlTab);
  }
}
// Navigation remains available even if the community's Firebase module fails.
if (typeof document !== 'undefined') initTabs(document);
