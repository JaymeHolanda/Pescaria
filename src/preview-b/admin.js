// Página isolada do Painel Admin (dist/admin.html).
import {
  renderAdminProPanel,
  setAdminCommunityContext,
  initFirebaseRealtimeSync,
  setupAdminAutoRefresh,
  refreshAdminDataFromFirebase,
  setupAdminPerspectiveListeners,
  purgeAdminTestUsers
} from './community-enhancements.js';

export const ADMIN_CREDENTIALS = { user: 'admin', pass: '@12332158holanda' };
const SESSION_KEY = 'mare-certa-admin-session-v1';

export function checkAdminCredentials(user, pass) {
  return String(user || '').trim() === ADMIN_CREDENTIALS.user && String(pass || '') === ADMIN_CREDENTIALS.pass;
}

function showPanel(loggedIn) {
  const login = document.getElementById('adminLoginCard');
  const panel = document.getElementById('adminPanelArea');
  if (login) login.hidden = loggedIn;
  if (panel) panel.hidden = !loggedIn;
  if (loggedIn) {
    purgeAdminTestUsers();
    initFirebaseRealtimeSync();
    setAdminCommunityContext({ uid: 'admin-master', email: 'admin@marecerta.com.br', displayName: 'Administrador' }, {}, {});
    renderAdminProPanel();
    setupAdminAutoRefresh();
    setupAdminPerspectiveListeners();
    refreshAdminDataFromFirebase();
  }
}

if (typeof document !== 'undefined') {
  let logged = false;
  try { logged = sessionStorage.getItem(SESSION_KEY) === '1'; } catch {}
  showPanel(logged);
  if (logged) {
    initFirebaseRealtimeSync();
  }

  document.getElementById('adminPurgeTestUsersBtn')?.addEventListener('click', () => {
    const ok = window.confirm('Deseja limpar todos os usuários e dados de testes do painel e do armazenamento local?');
    if (!ok) return;
    purgeAdminTestUsers();
    alert('✓ Dados de teste removidos com sucesso!');
  });

  document.getElementById('adminLoginForm')?.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const ok = checkAdminCredentials(form.elements.adminUser.value, form.elements.adminPass.value);
    document.getElementById('adminLoginError').hidden = ok;
    if (!ok) return;
    try { sessionStorage.setItem(SESSION_KEY, '1'); } catch {}
    form.reset();
    showPanel(true);
  });

  document.getElementById('adminLogoutBtn')?.addEventListener('click', () => {
    try { sessionStorage.removeItem(SESSION_KEY); } catch {}
    showPanel(false);
  });
}
