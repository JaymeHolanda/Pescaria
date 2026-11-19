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

// Função criptográfica síncrona SHA-256 para não expor credenciais em texto claro
function sha256Hex(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  var mathPow = Math.pow;
  var maxWord = mathPow(2, 32);
  var lengthProperty = 'length';
  var i, j;
  var result = '';
  var words = [];
  var asciiBitLength = (ascii ? ascii[lengthProperty] : 0) * 8;
  var hash = sha256Hex.h = sha256Hex.h || [];
  var k = sha256Hex.k = sha256Hex.k || [];
  var primeCounter = k[lengthProperty];
  var isComposite = {};
  for (var candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  hash = hash.slice(0);
  words[asciiBitLength >> 5] |= 0x80 << (24 - asciiBitLength % 32);
  words[((asciiBitLength + 64 >> 9) << 4) + 15] = asciiBitLength;
  for (i = 0; i < ascii[lengthProperty]; i++) {
    words[i >> 2] |= ascii.charCodeAt(i) << (24 - (i % 4) * 8);
  }
  for (j = 0; j < words[lengthProperty]; j += 16) {
    var w = words.slice(j, j + 16);
    var oldHash = hash;
    hash = hash.slice(0, 8);
    for (i = 0; i < 64; i++) {
      var w15 = w[i - 15], w2 = w[i - 2];
      var a = hash[0], e = hash[4];
      var temp1 = hash[7]
        + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
        + ((e & hash[5]) ^ ((~e) & hash[6]))
        + k[i]
        + (i < 16 ? (w[i] = (w[i] | 0)) : (w[i] = (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + (w[i - 7] | 0) + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0));
      var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
        + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }
    for (i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }
  for (i = 0; i < 8; i++) {
    for (j = 3; j >= 0; j--) {
      var b = (hash[i] >> (8 * j)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export const ADMIN_CONFIG = {
  user: 'admin',
  passHash: 'f18052d380daec9f2f67bae662d9a34078a21a0a32715a73456c25e5f36fbb92'
};

export const ADMIN_CREDENTIALS = {
  user: ADMIN_CONFIG.user,
  passHash: ADMIN_CONFIG.passHash
};

const SESSION_KEY = 'mare-certa-admin-session-v1';

export function checkAdminCredentials(user, pass) {
  const cleanUser = String(user || '').trim();
  const cleanPass = String(pass || '');
  if (!cleanUser || !cleanPass) return false;
  if (cleanUser !== ADMIN_CONFIG.user) return false;
  return sha256Hex(cleanPass) === ADMIN_CONFIG.passHash;
}

function showPanel(loggedIn) {
  const login = document.getElementById('adminLoginCard');
  const panel = document.getElementById('adminPanelArea');
  if (login) login.hidden = loggedIn;
  if (panel) panel.hidden = !loggedIn;
  if (loggedIn) {
    purgeAdminTestUsers();
    initFirebaseRealtimeSync();
    setAdminCommunityContext({ uid: 'admin-master', email: 'admin@horadamare.com.br', displayName: 'Administrador' }, {}, {});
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
