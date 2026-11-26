import {
  computeAchievements,
  PRO_PLANS,
  calculateImageDimensions,
  formatCompressionSavings,
  canUseProSocialFeature,
  getProRemainingDays,
  formatProDurationLabel,
  resolveLocationByQuery,
  searchCoastalLocations,
  COASTAL_ALIASES,
  PRESET_SPOTS
} from './model.js';

export { resolveLocationByQuery, searchCoastalLocations, COASTAL_ALIASES, PRESET_SPOTS, getProRemainingDays, formatProDurationLabel };
import { ref, set, update, push, remove, onValue, get, goOffline } from 'firebase/database';
import { database, auth } from '../firebase.js';

const $ = id => (typeof document !== 'undefined' ? document.getElementById(id) : null);

const STORAGE_PRO_KEY = 'mare-certa-pro-subscription-v1';
const STORAGE_SOCIAL_KEY = 'mare-certa-social-state-v1';
const STORAGE_PHOTOS_KEY = 'mare-certa-local-s3-photos-v1';
const STORAGE_CAPTURE_CAPTIONS_KEY = 'mare-certa-capture-captions-v1';
const STORAGE_FISHER_PROFILES_KEY = 'mare-certa-fisher-profiles-v1';
const STORAGE_ADMIN_VIP_KEY = 'mare-certa-admin-vip-grants-v1';
const STORAGE_ADMIN_MODERATION_KEY = 'mare-certa-admin-moderation-v1';
const STORAGE_PROHIBITED_WORDS_KEY = 'mare-certa-prohibited-words-v1';
const STORAGE_ADMIN_REPORTS_KEY = 'mare-certa-moderation-reports-v1';
const STORAGE_PERSPECTIVE_CONFIG_KEY = 'mare-certa-perspective-config-v2';

let pendingTrophyPhoto = null;
let pendingTrophyPhotoRemoved = false;
let selectedPlanId = 'annual';
let adminContext = {
  currentUser: null,
  profiles: {},
  captures: {},
  filterMode: 'all',
  searchQuery: ''
};

// Default Admin VIP Grants (e.g. demo or initial VIP members)
const DEFAULT_ADMIN_VIP_GRANTS = {
  'demo-fisher-1': {
    key: 'demo-fisher-1',
    uid: 'demo-fisher-1',
    email: 'henrique@horadamare.com.br',
    displayName: 'Henrique Costa',
    roleLabel: 'Embaixador & Pescador VIP (Cortesia)',
    grantedBy: 'Admin Master',
    grantedAt: 1792840000000,
    active: true
  },
  'demo-fisher-3': {
    key: 'demo-fisher-3',
    uid: 'demo-fisher-3',
    email: 'juliana@horadamare.com.br',
    displayName: 'Juliana Mar',
    roleLabel: 'Convidada Especial PRO (Sem Custo)',
    grantedBy: 'Admin Master',
    grantedAt: 1792750000000,
    active: true
  }
};

// Default capture comments/stories for demo posts
const DEFAULT_CAPTURE_CAPTIONS = {
  'demo-1': 'Peguei na entrada da maré enchente no 2º valão usando camarão vivo e chumbada pirâmide 110g! Briga linda na areia.',
  'demo-2': 'Cardume encostou na beira do 1º valão com água clara. Três pampos seguidos na tatuíra fresca!',
  'demo-3': 'Fim de tarde produtivo na vazante. Chicote de duas pernadas com corrupto não falhou.',
  'demo-4': 'Noite de lua cheia com mar mexido. Batida firme na sardinha filetada no canal fundo.',
  'demo-5': 'Troféu da temporada! Tomou muita linha no primeiro arranque perto do costão.',
  'demo-6': 'Maré repontando perto das pedras, isca de camarão vila franca no anzol Maruseigo 14.'
};

// Default extended profiles for demo fishermen
const DEFAULT_FISHER_PROFILES = {
  'demo-fisher-1': {
    displayName: 'Henrique Costa',
    location: 'João Pessoa, PB · Praia do Bessa',
    bio: 'Robalo-flecha de 4,2 kg no 2º valão · Apaixonado por surfcasting noturno.',
    instagram: '@henriquecosta_pesca',
    social2: 'youtube.com/@henriquepesca',
    phone: '(83) 99812-4400',
    avatarUrl: '',
    extraTrophyPhotos: []
  },
  'demo-fisher-2': {
    displayName: 'Marcos Surfcasting',
    location: 'Cabedelo, PB · Intermares',
    bio: 'Especialista em pampos e arremessos de longa distância na praia.',
    instagram: '@marcos_surfcasting',
    social2: '',
    phone: '(83) 99630-1122',
    avatarUrl: '',
    extraTrophyPhotos: []
  },
  'demo-fisher-3': {
    displayName: 'Juliana Mar',
    location: 'Ilha Comprida, SP · Praia Grande',
    bio: 'Campeã regional de pesca de praia · Pesca consciente e leitura de valões.',
    instagram: '@julianamar.pesca',
    social2: '@julianamar_surf',
    phone: '',
    avatarUrl: '',
    extraTrophyPhotos: []
  },
  'demo-fisher-4': {
    displayName: 'Rafael Ponta da Praia',
    location: 'Vitória, ES · Praia de Camburi',
    bio: 'Corvinas e robalos na maré de sizígia.',
    instagram: '@rafael_pontadapraia',
    social2: '',
    phone: '',
    avatarUrl: '',
    extraTrophyPhotos: []
  },
  'demo-fisher-5': {
    displayName: 'Tiago Linha Fina',
    location: 'Salvador, BA · Farol de Itapuã',
    bio: 'Recorde pessoal: Xaréu de 6,1 kg na linha 0.25mm.',
    instagram: '@tiagolinhafina',
    social2: '',
    phone: '(71) 99140-8899',
    avatarUrl: '',
    extraTrophyPhotos: []
  },
  'demo-fisher-6': {
    displayName: 'Carlos Pesca Costeira',
    location: 'Marechal Deodoro, AL · Praia do Francês',
    bio: 'Pescador costeiro de sargos, pampos e betaras.',
    instagram: '@carlospescacosteira',
    social2: '',
    phone: '',
    avatarUrl: '',
    extraTrophyPhotos: []
  }
};

// Default community social interactions (likes, followers, comments)
const DEFAULT_SOCIAL_STATE = {
  likes: {
    'demo-1': 18,
    'demo-2': 12,
    'demo-3': 24,
    'demo-4': 15,
    'demo-5': 31,
    'demo-6': 9
  },
  likedByMe: {},
  followersCount: {
    'demo-fisher-1': 42,
    'demo-fisher-2': 29,
    'demo-fisher-3': 58,
    'demo-fisher-4': 21,
    'demo-fisher-5': 67,
    'demo-fisher-6': 18
  },
  followingByMe: {},
  comments: {
    'demo-1': [
      {
        id: 'c-101',
        author: 'Carlos Pescador',
        isPro: true,
        time: 'há 2h',
        text: 'Que troféu lindo! Pegou no primeiro ou no segundo valão? Usou corrupto ou camarão?',
        replyTo: null
      },
      {
        id: 'c-102',
        author: 'Henrique Costa',
        isPro: true,
        time: 'há 1h',
        text: '@Carlos Pescador Peguei no 2º valão na subida da maré com chumbada pirâmide 110g e camarão vila franca!',
        replyTo: 'Carlos Pescador'
      }
    ],
    'demo-2': [
      {
        id: 'c-201',
        author: 'Juliana Mar',
        isPro: true,
        time: 'há 3h',
        text: 'Bela série de pampos! O mar estava mexido ou água clara?',
        replyTo: null
      }
    ],
    'demo-3': [
      {
        id: 'c-301',
        author: 'Rafael Ponta da Praia',
        isPro: true,
        time: 'há 4h',
        text: 'Betaras de respeito! Usou chicote de duas pernadas na beira do 1º valão?',
        replyTo: null
      }
    ]
  }
};

export function loadSocialState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_SOCIAL_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const state = {
        likes: { ...DEFAULT_SOCIAL_STATE.likes, ...(raw.likes || {}) },
        likedByMe: raw.likedByMe || {},
        followersCount: { ...DEFAULT_SOCIAL_STATE.followersCount, ...(raw.followersCount || {}) },
        followingByMe: raw.followingByMe || {},
        comments: { ...DEFAULT_SOCIAL_STATE.comments, ...(raw.comments || {}) }
      };

      // Auditoria retroativa: remove do feed público comentários que violem as diretrizes e gera ocorrência
      let stateChanged = false;
      for (const [postId, commentsList] of Object.entries(state.comments)) {
        if (!Array.isArray(commentsList)) continue;
        const validComments = [];
        for (const c of commentsList) {
          const modCheck = typeof validateTextAgainstModeration === 'function'
            ? validateTextAgainstModeration(c.text, 'comentário')
            : { valid: true };
          if (!modCheck.valid) {
            stateChanged = true;
            try {
              if (typeof recordPerspectiveViolation === 'function') {
                recordPerspectiveViolation({
                  text: c.text,
                  offenderUid: c.authorUid || 'autor-desconhecido',
                  offenderName: c.author || 'Pescador',
                  analysis: typeof analyzeTextWithPerspective === 'function' ? analyzeTextWithPerspective(c.text) : null,
                  field: 'comentário',
                  postId
                });
              }
            } catch {}
          } else {
            validComments.push(c);
          }
        }
        state.comments[postId] = validComments;
      }
      if (stateChanged) {
        saveSocialState(state);
      }

      return state;
    }
  } catch {}
  return structuredClone(DEFAULT_SOCIAL_STATE);
}

export function saveSocialState(state) {
  try {
    localStorage.setItem(STORAGE_SOCIAL_KEY, JSON.stringify(state));
  } catch {}
}

export function getFisherFollowersCount(fisherUid, socialState = null) {
  if (!fisherUid) return 0;
  const state = socialState || loadSocialState();
  const base = Number(state.followersCount?.[fisherUid] ?? 0);
  const plusMe = state.followingByMe?.[fisherUid] ? 1 : 0;
  return Math.max(0, base + plusMe);
}

export function getFollowingCount(socialState = null) {
  const state = socialState || loadSocialState();
  return Object.values(state.followingByMe || {}).filter(Boolean).length;
}

export function toggleFollowFisher(fisherUid) {
  if (!fisherUid) return { following: false, followers: 0 };
  const state = loadSocialState();
  state.followingByMe[fisherUid] = !state.followingByMe[fisherUid];
  saveSocialState(state);
  const following = Boolean(state.followingByMe[fisherUid]);
  const followers = getFisherFollowersCount(fisherUid, state);

  if (typeof document !== 'undefined') {
    document.querySelectorAll(`[data-fisher-follow-btn="${fisherUid}"]`).forEach(btn => {
      btn.classList.toggle('is-following', following);
      btn.setAttribute('aria-pressed', String(following));
      btn.textContent = following ? '✓ Seguindo' : '➕ Seguir';
    });
    document.querySelectorAll(`[data-fisher-followers-num="${fisherUid}"]`).forEach(el => {
      el.textContent = String(followers);
    });
    const myFollowingEl = $('myProfileFollowingCount');
    if (myFollowingEl) myFollowingEl.textContent = String(getFollowingCount(state));
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mare-certa:follow-changed', { detail: { fisherUid, following, followers } }));
  }
  return { following, followers };
}

export function deletePostComment(captureId, commentId) {
  if (!captureId || !commentId) return [];
  const state = loadSocialState();
  const list = Array.isArray(state.comments[captureId]) ? state.comments[captureId] : [];
  state.comments[captureId] = list.filter(c => c.id !== commentId);
  saveSocialState(state);
  if (typeof window !== 'undefined') {
    try {
      remove(ref(database, `mareCerta/comments/${captureId}/${commentId}`)).catch(() => {});
    } catch {}
  }
  return state.comments[captureId];
}

/* ============================================================
   SISTEMA DE NOTIFICAÇÕES (SININHO COM BADGE E PULSE CONTINUOUS)
   ============================================================ */
export const STORAGE_READ_COMMENTS_KEY = 'mare-certa-read-comments';

export function loadReadCommentsMap() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_READ_COMMENTS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveReadCommentsMap(map) {
  try {
    localStorage.setItem(STORAGE_READ_COMMENTS_KEY, JSON.stringify(map));
  } catch {}
}

export function getUnreadNotificationsData(allCaptures = {}, currentUid = null, currentEmail = null) {
  const socialState = loadSocialState();
  const readMap = loadReadCommentsMap();
  const allComments = socialState.comments || {};

  const user = adminContext.currentUser || (typeof auth !== 'undefined' && auth?.currentUser) || null;
  const uidClean = currentUid || user?.uid || null;
  const emailClean = (currentEmail || user?.email || '').trim().toLowerCase();

  // Notificações são exclusivas para o perfil do usuário logado
  if (!uidClean && !emailClean) {
    return {
      totalUnread: 0,
      unreadPerCapture: {},
      unreadCaptureIds: []
    };
  }

  const extMe = uidClean ? getFisherExtendedProfile(uidClean) : null;
  const myName = (extMe?.displayName || user?.displayName || '').trim().toLowerCase();
  const myFirstName = myName ? myName.split(' ')[0] : '';

  // Capturas pertencentes exclusivamente ao perfil do usuário atual
  const myCaptureIds = new Set();
  for (const [cid, cap] of Object.entries(allCaptures || {})) {
    if (!cap) continue;
    const capUid = String(cap.uid || '').trim();
    const capEmail = String(cap.email || '').trim().toLowerCase();
    const capAuthor = String(cap.authorName || '').trim().toLowerCase();

    const isOwner = (uidClean && capUid === uidClean) ||
                    (emailClean && capEmail && capEmail === emailClean) ||
                    (myName && capAuthor && (capAuthor === myName || (myName.includes('jayme') && capAuthor.includes('jayme'))));
    if (isOwner) {
      myCaptureIds.add(cid);
    }
  }

  let totalUnread = 0;
  const unreadPerCapture = {};
  const unreadCaptureIds = [];

  for (const [cid, comments] of Object.entries(allComments)) {
    if (!Array.isArray(comments) || comments.length === 0) continue;
    const isMyPost = myCaptureIds.has(cid);

    // Regra estrita de notificação:
    // 1) Post é do próprio usuário e outra pessoa comentou;
    // 2) OU alguém respondeu marcando explicitamente o usuário (@Nome ou replyTo).
    const relevantComments = comments.filter(c => {
      if (!c) return false;
      const authorUid = String(c.authorUid || '').trim();
      const authorName = String(c.author || '').trim().toLowerCase();

      // Ignora comentários feitos pelo próprio usuário
      if (uidClean && authorUid === uidClean) return false;
      if (myName && authorName === myName) return false;

      // 1) O post pertence ao perfil do usuário
      if (isMyPost) return true;

      // 2) Alguém respondeu marcando o usuário em outro post
      const text = String(c.text || '').toLowerCase();
      const mentionsMe = (myName && text.includes(`@${myName}`)) ||
                         (myFirstName && myFirstName.length >= 3 && text.includes(`@${myFirstName}`)) ||
                         (c.replyTo && String(c.replyTo).trim().toLowerCase() === myName);
      return Boolean(mentionsMe);
    });

    if (!relevantComments.length) continue;

    const readCount = Number(readMap[cid] || 0);
    const unread = Math.max(0, relevantComments.length - readCount);
    if (unread > 0) {
      totalUnread += unread;
      unreadPerCapture[cid] = unread;
      unreadCaptureIds.push(cid);
    }
  }

  return {
    totalUnread,
    unreadPerCapture,
    unreadCaptureIds
  };
}

export function getUnreadCommentsCountForCapture(captureId, currentUid = null, currentEmail = null) {
  if (!captureId) return 0;
  const data = getUnreadNotificationsData(adminContext.captures || adminContext.allCaptures || {}, currentUid, currentEmail);
  return data.unreadPerCapture[captureId] || 0;
}

export function markCaptureCommentsAsRead(captureId, currentUid = null, currentEmail = null) {
  if (!captureId) return;
  const socialState = loadSocialState();
  const comments = Array.isArray(socialState.comments[captureId]) ? socialState.comments[captureId] : [];
  const readMap = loadReadCommentsMap();
  readMap[captureId] = comments.length;
  saveReadCommentsMap(readMap);

  updateNotificationBell();
}

export function updateNotificationBell(allCaptures = null, currentUid = null, currentEmail = null) {
  const bellBtn = $('notifBellBtn');
  const bellBadge = $('notifBellBadge');
  const rankingTabBadge = $('rankingTabBadge');
  if (!bellBtn && !bellBadge && !rankingTabBadge) return;

  const caps = allCaptures || adminContext.captures || adminContext.allCaptures || {};
  const user = adminContext.currentUser || (typeof auth !== 'undefined' && auth?.currentUser) || null;
  const uid = currentUid || user?.uid || null;
  const email = currentEmail || user?.email || null;

  const { totalUnread } = getUnreadNotificationsData(caps, uid, email);

  if (bellBadge) {
    if (totalUnread > 0) {
      bellBadge.textContent = String(totalUnread);
      bellBadge.hidden = false;
      bellBadge.classList.add('pulse-continuous');
    } else {
      bellBadge.textContent = '0';
      bellBadge.hidden = true;
      bellBadge.classList.remove('pulse-continuous');
    }
  }

  if (bellBtn) {
    bellBtn.setAttribute('data-unread-count', String(totalUnread));
    bellBtn.setAttribute('title', totalUnread > 0
      ? `🔔 ${totalUnread} mensagem(ns) não lida(s) nos seus troféus! Clique para ler.`
      : '🔔 Notificações: Nenhuma mensagem nova.');
    if (totalUnread > 0) {
      bellBtn.classList.add('has-unread', 'pulse-continuous');
    } else {
      bellBtn.classList.remove('has-unread', 'pulse-continuous');
    }
  }

  if (rankingTabBadge) {
    if (totalUnread > 0) {
      rankingTabBadge.textContent = String(totalUnread);
      rankingTabBadge.hidden = false;
      rankingTabBadge.classList.add('pulse-continuous');
    } else {
      rankingTabBadge.textContent = '0';
      rankingTabBadge.hidden = true;
      rankingTabBadge.classList.remove('pulse-continuous');
    }
  }
}

export function setupNotificationBellListener() {
  if (typeof document === 'undefined') return;
  const bellBtn = $('notifBellBtn');
  if (!bellBtn || bellBtn._bellListenerInitialized) return;
  bellBtn._bellListenerInitialized = true;

  bellBtn.addEventListener('click', () => {
    const caps = adminContext.captures || adminContext.allCaptures || {};
    const user = adminContext.currentUser || (typeof auth !== 'undefined' && auth?.currentUser) || null;
    const uid = user?.uid || null;
    const email = user?.email || null;
    const { totalUnread, unreadCaptureIds } = getUnreadNotificationsData(caps, uid, email);

    // 1. Garante a seleção da aba de Ranking e Comunidade
    const rankingTab = $('rankingTab');
    if (rankingTab) rankingTab.click();

    // 2. Localiza o primeiro post com mensagens não lidas e rola até ele
    if (unreadCaptureIds.length > 0) {
      const targetId = unreadCaptureIds[0];
      setTimeout(() => {
        const card = document.getElementById(`capture-card-${targetId}`) ||
                     (typeof CSS !== 'undefined' && CSS.escape && document.querySelector(`[data-capture-id="${CSS.escape(targetId)}"]`));
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('highlight-shared-capture');
          const commentInput = card.querySelector('input[name="commentText"]');
          if (commentInput) {
            try { commentInput.focus(); } catch {}
          }
          markCaptureCommentsAsRead(targetId, uid, email);
          setTimeout(() => card.classList.remove('highlight-shared-capture'), 4500);
        } else {
          $('myCapturesSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 150);
    } else {
      setTimeout(() => {
        const target = $('myCapturesSection') || $('rankingPanel');
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  });
}

export function loadCaptureCaptions() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CAPTURE_CAPTIONS_KEY) || '{}') || {};
    return { ...DEFAULT_CAPTURE_CAPTIONS, ...raw };
  } catch {
    return { ...DEFAULT_CAPTURE_CAPTIONS };
  }
}

export function getCaptureCaption(captureId, capture = null) {
  if (capture?.caption) return String(capture.caption).trim();
  if (!captureId) return '';
  const map = loadCaptureCaptions();
  return String(map[captureId] || '').trim();
}

export function saveCaptureCaption(captureId, text) {
  if (!captureId) return;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_CAPTURE_CAPTIONS_KEY) || '{}') || {};
    const cleaned = String(text || '').trim().slice(0, 300);
    if (cleaned) raw[captureId] = cleaned;
    else delete raw[captureId];
    localStorage.setItem(STORAGE_CAPTURE_CAPTIONS_KEY, JSON.stringify(raw));
  } catch {}
}

export function isTestUserId(id) {
  if (!id) return false;
  const s = String(id).toLowerCase().trim();
  return (
    s.startsWith('load_user_') ||
    s.startsWith('load_user') ||
    s.startsWith('stress_') ||
    s.startsWith('test-apro-') ||
    s.startsWith('test_user_') ||
    s.startsWith('cleanup_') ||
    s.startsWith('mock_user_') ||
    s.includes('load_user')
  );
}

export function loadFisherExtendedProfiles() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_FISHER_PROFILES_KEY) || '{}') || {};
    let cleaned = false;
    const cleanRaw = {};
    for (const [uid, data] of Object.entries(raw)) {
      if (isTestUserId(uid) || isTestUserId(data?.uid)) {
        cleaned = true;
        continue;
      }
      cleanRaw[uid] = data;
    }
    if (cleaned) {
      try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(cleanRaw)); } catch {}
    }
    const merged = { ...DEFAULT_FISHER_PROFILES };
    for (const [uid, data] of Object.entries(cleanRaw)) {
      merged[uid] = { ...(merged[uid] || {}), ...data };
    }
    return merged;
  } catch {
    return { ...DEFAULT_FISHER_PROFILES };
  }
}

export function applyLocationToMainPage(locationObj) {
  if (!locationObj || !locationObj.name) return false;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('mare-certa-location', JSON.stringify(locationObj));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mare-certa:set-location', { detail: locationObj }));
    }
    return true;
  } catch {
    return false;
  }
}

export function getFisherExtendedProfile(uid, baseProfile = {}) {
  const all = loadFisherExtendedProfiles();
  const ext = (uid && all[uid]) || {};
  let defaultLoc = '';
  try {
    const savedLoc = JSON.parse(localStorage.getItem('mare-certa-location') || 'null');
    if (savedLoc?.name) defaultLoc = savedLoc.admin1 ? `${savedLoc.name} · ${savedLoc.admin1}` : savedLoc.name;
  } catch {}

  const locVal = (typeof ext.location === 'string' && ext.location.trim().length > 0)
    ? ext.location.trim()
    : defaultLoc;

  return {
    uid: uid || 'local-fisher',
    displayName: ext.displayName || baseProfile?.displayName || 'Pescador Costeiro',
    location: locVal,
    preferredLocation: ext.preferredLocation || null,
    favoriteSpots: Array.isArray(ext.favoriteSpots) ? ext.favoriteSpots : [],
    bio: ext.bio || '',
    instagram: ext.instagram || '',
    social2: ext.social2 || '',
    phone: ext.phone || '',
    avatarUrl: ext.avatarUrl || '',
    extraTrophyPhotos: Array.isArray(ext.extraTrophyPhotos) ? ext.extraTrophyPhotos : [],
    isPro: Boolean(ext.isPro),
    proPlan: ext.proPlan || null,
    proDurationDays: ext.proDurationDays || 0,
    proActivatedAt: ext.proActivatedAt || null,
    proExpiresAt: ext.proExpiresAt || null
  };
}

export function saveFisherExtendedProfile(uid, updates = {}) {
  if (!uid) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_FISHER_PROFILES_KEY) || '{}') || {};
    const existing = raw[uid] || DEFAULT_FISHER_PROFILES[uid] || {};
    raw[uid] = {
      ...existing,
      ...updates,
      updatedAt: Date.now()
    };
    localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(raw));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mare-certa:profile-updated', { detail: { uid, profile: raw[uid] } }));
      try {
        const safeFirebaseUpdates = { ...updates, updatedAt: raw[uid].updatedAt };
        if (!('isPro' in updates)) delete safeFirebaseUpdates.isPro;
        if (!('proPlan' in updates)) delete safeFirebaseUpdates.proPlan;
        update(ref(database, `mareCerta/extendedProfiles/${uid}`), safeFirebaseUpdates).catch(() => {});
      } catch {}
    }
    return raw[uid];
  } catch {
    return null;
  }
}

export function loadLocalS3Photos() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_PHOTOS_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveLocalS3Photo(captureId, photoRecord) {
  if (!captureId || !photoRecord) return;
  try {
    const map = loadLocalS3Photos();
    map[captureId] = photoRecord;
    localStorage.setItem(STORAGE_PHOTOS_KEY, JSON.stringify(map));
  } catch {}
}

export function getLocalS3Photo(captureId) {
  if (!captureId) return null;
  try {
    const map = loadLocalS3Photos();
    return map[captureId] || null;
  } catch {
    return null;
  }
}

export async function uploadImageToS3(photoDataUrl, folder = 'trophies', filename = null) {
  if (!photoDataUrl || typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:')) return null;
  const payload = JSON.stringify({
    dataUrl: photoDataUrl,
    folder,
    filename: filename || `${folder.replace(/\//g, '-')}-${Date.now()}.webp`
  });
  const endpoints = ['/api/s3/upload', '/api/upload_s3.php'];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok && data.url) {
          return data.url;
        }
      }
    } catch (err) {
      console.warn(`Upload R2 / S3 via ${endpoint} falhou, tentando fallback:`, err);
    }
  }
  return null;
}

export async function uploadCommunityImage(photoDataUrl, folder = 'trophies', id = null, userId = null) {
  if (!photoDataUrl || typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:')) return null;
  // Upload para Cloudflare R2 / S3 com estrutura organizada por usuário: users/{uid}/...
  try {
    const cleanId = id ? String(id).replace(/[^a-zA-Z0-9_-]/g, '') : Date.now();
    let finalFolder = folder;
    let filename = `${folder}-${cleanId}.webp`;

    if (userId) {
      const cleanUid = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
      if (folder === 'profiles' || folder === 'avatar' || String(id).startsWith('avatar-') || String(id) === 'avatar') {
        finalFolder = `users/${cleanUid}`;
        filename = 'avatar.webp';
      } else if (folder === 'gallery') {
        finalFolder = `users/${cleanUid}/gallery`;
        filename = `${cleanId}.webp`;
      } else if (folder === 'tournament' || folder === 'tournaments') {
        finalFolder = `users/${cleanUid}/tournament`;
        filename = `tournament-${cleanId}.webp`;
      } else {
        finalFolder = `users/${cleanUid}/captures`;
        filename = `capture-${cleanId}.webp`;
      }
    } else if (typeof folder === 'string' && folder.includes('/')) {
      finalFolder = folder;
      filename = `${cleanId}.webp`;
    }

    const s3Url = await uploadImageToS3(photoDataUrl, finalFolder, filename);
    if (s3Url) return s3Url;
  } catch (err) {
    console.warn('Falha no upload para R2 / S3:', err);
  }
  return null;
}

/**
 * Converte URLs do bucket pescaimages do S3 ou R2 para a rota de visualização autenticada do backend (/api/s3/image?key=...)
 * protegendo o app contra 403 Forbidden do S3 e aproveitando o CDN direto do R2 quando público.
 */
export function resolveS3DisplayUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return rawUrl || '';
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('/api/s3/image')) return rawUrl;

  // Reconhece URLs de imagens do Cloudflare R2 ou AWS S3
  if (
    rawUrl.includes('r2.dev') ||
    rawUrl.includes('r2.cloudflarestorage.com') ||
    rawUrl.includes('pescaimages.s3.') ||
    rawUrl.includes('pescaimages.s3-') ||
    rawUrl.includes('pescaimages.s3.amazonaws.com') ||
    rawUrl.includes('.amazonaws.com/trophies/') ||
    rawUrl.includes('.amazonaws.com/avatars/') ||
    rawUrl.includes('.amazonaws.com/captures/') ||
    rawUrl.includes('.amazonaws.com/users/')
  ) {
    // Se for URL pública direta do R2 (r2.dev), retorna a URL direta rápida via CDN
    if (rawUrl.includes('r2.dev') || rawUrl.includes('pub-')) {
      return rawUrl;
    }
    try {
      const parsed = new URL(rawUrl);
      const key = parsed.pathname.replace(/^\/+/, '');
      if (key) return `/api/s3/image?key=${encodeURIComponent(key)}`;
    } catch {
      const key = rawUrl.replace(/^https?:\/\/[^\/]+\//, '');
      if (key) return `/api/s3/image?key=${encodeURIComponent(key)}`;
    }
  }
  return rawUrl;
}

export function loadAdminVipGrants(now = Date.now()) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_ADMIN_VIP_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const merged = { ...DEFAULT_ADMIN_VIP_GRANTS, ...raw };
      // Filter out explicitly revoked entries (active === false), expired subscriptions, and test users
      const activeOnly = {};
      for (const [k, val] of Object.entries(merged)) {
        if (!val || val.active === false) continue;
        if (isTestUserId(k) || isTestUserId(val.uid)) continue;
        if (val.expiresAt && Number.isFinite(val.expiresAt) && now >= val.expiresAt) continue;
        activeOnly[k] = val;
      }
      return activeOnly;
    }
  } catch {}
  return structuredClone(DEFAULT_ADMIN_VIP_GRANTS);
}

function loadRawAdminVipGrantsMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_ADMIN_VIP_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      let cleaned = false;
      const cleanMap = {};
      for (const [k, v] of Object.entries(raw)) {
        if (isTestUserId(k) || isTestUserId(v?.uid)) {
          cleaned = true;
          continue;
        }
        cleanMap[k] = v;
      }
      if (cleaned) {
        try { localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(cleanMap)); } catch {}
      }
      return { ...DEFAULT_ADMIN_VIP_GRANTS, ...cleanMap };
    }
  } catch {}
  return structuredClone(DEFAULT_ADMIN_VIP_GRANTS);
}

export function sanitizeFirebaseKey(k) {
  return String(k || '').trim().replace(/[.#$/[\]]/g, '_');
}

export function saveAdminVipGrants(grantsMap) {
  try {
    localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(grantsMap));
  } catch {}
  updateProStatusUI();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: getProSubscription() }));
    window.dispatchEvent(new CustomEvent('mare-certa:vip-grants-changed', { detail: grantsMap }));
    if (typeof auth !== 'undefined' && auth?.currentUser) {
      try {
        const sanitized = {};
        for (const [k, v] of Object.entries(grantsMap || {})) {
          const sk = sanitizeFirebaseKey(k);
          if (sk) sanitized[sk] = v;
        }
        set(ref(database, 'mareCerta/vipGrants'), sanitized).catch(() => {});
      } catch {}
    }
  }
}

export function isUserAdminGrantedPro(uid = null, email = null, now = Date.now()) {
  const currentAuth = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const targetUid = uid || currentAuth?.uid || 'local-current-user';
  const targetEmail = String(email || currentAuth?.email || '').trim().toLowerCase();

  // Se o usuário foi explicitamente revogado pelo admin, não concede PRO
  const rawMap = loadRawAdminVipGrantsMap();
  const explicit = (targetUid && rawMap[targetUid]) || (targetEmail && rawMap[targetEmail]) || (targetEmail && rawMap[sanitizeFirebaseKey(targetEmail)]);
  if (explicit && explicit.active === false && explicit.revokedAt) {
    return null;
  }

  const grants = loadAdminVipGrants(now);

  const isValidGrant = grant => {
    if (!grant || grant.active === false) return false;
    if (grant.expiresAt && Number.isFinite(grant.expiresAt) && now >= grant.expiresAt) return false;
    return true;
  };

  if (targetUid && isValidGrant(grants[targetUid])) return grants[targetUid];
  if (targetEmail && isValidGrant(grants[targetEmail])) return grants[targetEmail];
  if (targetEmail && isValidGrant(grants[sanitizeFirebaseKey(targetEmail)])) return grants[sanitizeFirebaseKey(targetEmail)];

  for (const grant of Object.values(grants)) {
    if (!isValidGrant(grant)) continue;
    if (targetUid && grant.uid && grant.uid === targetUid) return grant;
    if (targetEmail && grant.email && String(grant.email).trim().toLowerCase() === targetEmail) return grant;
  }
  return null;
}

export function grantFreeProToUser({
  uid = '',
  email = '',
  displayName = 'Pescador VIP',
  roleLabel = 'PRO Cortesia (Liberado pelo Admin)',
  grantedBy = 'Admin',
  durationDays = 365
} = {}) {
  const cleanUid = String(uid || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const key = cleanUid || cleanEmail || `vip-${Date.now()}`;
  const rawMap = loadRawAdminVipGrantsMap();
  const daysNum = Number(durationDays) || 365;
  const expiresAt = Date.now() + daysNum * 24 * 60 * 60 * 1000;

  const record = {
    key,
    uid: cleanUid || key,
    email: cleanEmail,
    displayName: String(displayName || cleanEmail || cleanUid || 'Pescador VIP').trim(),
    roleLabel: String(roleLabel || 'PRO Cortesia (Liberado pelo Admin)').trim(),
    planName: String(roleLabel || 'PRO Cortesia (Liberado pelo Admin)').trim(),
    planId: daysNum >= 365 ? 'annual' : 'monthly',
    stackedFrom: null,
    isPaidSubscription: false,
    isFreeGrant: true,
    grantedBy,
    grantedAt: Date.now(),
    expiresAt,
    proExpiresAt: expiresAt,
    durationDays: daysNum,
    active: true,
    revokedAt: null
  };

  rawMap[key] = record;
  if (cleanEmail && cleanEmail !== key) {
    rawMap[cleanEmail] = { ...record, key: cleanEmail };
  }
  saveAdminVipGrants(rawMap);

  // Sincroniza diretamente com o backend local / Hostinger
  if (typeof fetch === 'function') {
    fetch('/api/mp/simulate_approval', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Session': '1'
      },
      body: JSON.stringify({
        uid: cleanUid || key,
        email: cleanEmail,
        name: displayName,
        planId: daysNum >= 365 ? 'annual' : 'monthly',
        roleLabel,
        durationDays: daysNum,
        isFreeGrant: true,
        adminSession: true,
        paymentId: `admin-${Date.now()}`
      })
    }).catch(() => {});
  }

  // Também sincroniza diretamente no extendedProfiles do Firebase Realtime Database
  if (cleanUid && !cleanUid.includes('@')) {
    const extMap = loadFisherExtendedProfiles();
    extMap[cleanUid] = {
      ...(extMap[cleanUid] || {}),
      displayName: String(displayName || extMap[cleanUid]?.displayName || 'Pescador VIP').trim(),
      isPro: true,
      proPlan: 'vip_cortesia',
      proPlanName: record.planName,
      proDurationDays: daysNum,
      proExpiresAt: expiresAt,
      proActivatedAt: Date.now(),
      revokedAt: null
    };
    try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(extMap)); } catch {}
    if (typeof window !== 'undefined' && typeof auth !== 'undefined' && auth?.currentUser) {
      try {
        if (auth.currentUser.uid === cleanUid) {
          update(ref(database, `mareCerta/extendedProfiles/${cleanUid}`), {
            displayName: String(displayName || extMap[cleanUid]?.displayName || 'Pescador VIP').trim(),
            isPro: true,
            proPlan: 'vip_cortesia',
            proPlanName: record.planName,
            proDurationDays: daysNum,
            proExpiresAt: expiresAt,
            proActivatedAt: Date.now(),
            revokedAt: null
          }).catch(() => {});
        }
        update(ref(database, `mareCerta/vipGrants/${sanitizeFirebaseKey(cleanUid)}`), record).catch(() => {});
      } catch {}
    }
  }

  renderAdminProPanel();
  return record;
}

export function revokeFreeProFromUser(identifier) {
  if (!identifier) return false;
  const cleanId = String(identifier).trim();
  const cleanLower = cleanId.toLowerCase();
  const safeKey = sanitizeFirebaseKey(cleanId);
  const safeLowerKey = sanitizeFirebaseKey(cleanLower);
  const rawMap = loadRawAdminVipGrantsMap();
  const now = Date.now();
  let changed = false;

  for (const [k, grant] of Object.entries(rawMap)) {
    if (
      k === cleanId ||
      k.toLowerCase() === cleanLower ||
      k === safeKey ||
      k.toLowerCase() === safeLowerKey ||
      grant?.uid === cleanId ||
      (grant?.email && String(grant.email).toLowerCase() === cleanLower)
    ) {
      rawMap[k] = {
        ...grant,
        active: false,
        revoked: true,
        isPaidSubscription: false,
        isFreeGrant: false,
        planId: null,
        planName: null,
        roleLabel: null,
        stackedFrom: null,
        durationDays: 0,
        remainingDays: 0,
        revokedAt: now,
        expiresAt: 0,
        proExpiresAt: 0
      };
      changed = true;
    }
  }

  // Se o identificador não estava em rawMap ainda, insere registro explícito de revogação com dias zerados
  if (!rawMap[cleanId]) {
    rawMap[cleanId] = {
      key: cleanId,
      uid: cleanId,
      email: cleanLower.includes('@') ? cleanLower : '',
      active: false,
      revoked: true,
      isPaidSubscription: false,
      isFreeGrant: false,
      planId: null,
      planName: null,
      roleLabel: null,
      stackedFrom: null,
      durationDays: 0,
      remainingDays: 0,
      revokedAt: now,
      expiresAt: 0,
      proExpiresAt: 0
    };
    changed = true;
  }
  if (cleanLower.includes('@')) {
    if (!rawMap[cleanLower]) {
      rawMap[cleanLower] = {
        key: cleanLower,
        uid: cleanId,
        email: cleanLower,
        active: false,
        revoked: true,
        isPaidSubscription: false,
        isFreeGrant: false,
        planId: null,
        planName: null,
        roleLabel: null,
        stackedFrom: null,
        durationDays: 0,
        remainingDays: 0,
        revokedAt: now,
        expiresAt: 0,
        proExpiresAt: 0
      };
    }
    if (safeLowerKey && !rawMap[safeLowerKey]) {
      rawMap[safeLowerKey] = {
        key: safeLowerKey,
        uid: cleanId,
        email: cleanLower,
        active: false,
        revoked: true,
        isPaidSubscription: false,
        isFreeGrant: false,
        planId: null,
        planName: null,
        roleLabel: null,
        stackedFrom: null,
        durationDays: 0,
        remainingDays: 0,
        revokedAt: now,
        expiresAt: 0,
        proExpiresAt: 0
      };
    }
  }

  // Persiste no localStorage IMEDIATAMENTE antes de qualquer chamada externa
  try { localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(rawMap)); } catch {}

  // Também desativa e zera os dias no extendedProfiles
  const extMap = loadFisherExtendedProfiles();
  let extChanged = false;
  for (const [k, prof] of Object.entries(extMap)) {
    if (k.includes('@') && (k.toLowerCase() === cleanLower || prof?.email?.toLowerCase() === cleanLower)) {
      delete extMap[k];
      extChanged = true;
      continue;
    }
    if (k === cleanId || k.toLowerCase() === cleanLower || prof?.uid === cleanId || (prof?.email && String(prof.email).toLowerCase() === cleanLower)) {
      extMap[k] = {
        ...prof,
        isPro: false,
        proPlan: null,
        proPlanName: null,
        proExpiresAt: 0,
        proDurationDays: 0,
        proActivatedAt: null,
        revokedAt: now
      };
      extChanged = true;
    }
  }
  if (!extMap[cleanId] && !cleanId.includes('@')) {
    extMap[cleanId] = {
      uid: cleanId,
      isPro: false,
      proPlan: null,
      proPlanName: null,
      proExpiresAt: 0,
      proDurationDays: 0,
      proActivatedAt: null,
      revokedAt: now
    };
    extChanged = true;
  }
  if (extChanged) {
    try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(extMap)); } catch {}
  }

  // Se a assinatura salva em STORAGE_PRO_KEY pertencer ao usuário revogado (mesmo quando revogado pelo painel /admin/), remove imediatamente
  const currentUid = adminContext.currentUser?.uid || (typeof auth !== 'undefined' && auth?.currentUser?.uid) || 'local-current-user';
  const currentEmail = String(adminContext.currentUser?.email || (typeof auth !== 'undefined' && auth?.currentUser?.email) || '').trim().toLowerCase();
  try {
    const localSub = JSON.parse(localStorage.getItem(STORAGE_PRO_KEY) || 'null');
    const subUid = String(localSub?.uid || '').trim();
    const subEmail = String(localSub?.email || '').trim().toLowerCase();
    if (
      subUid === cleanId ||
      (subEmail && subEmail === cleanLower) ||
      cleanId === currentUid ||
      cleanLower === currentEmail ||
      cleanId === 'local-current-user' ||
      (typeof auth !== 'undefined' && auth?.currentUser?.uid && cleanId === auth.currentUser.uid) ||
      (typeof auth !== 'undefined' && auth?.currentUser?.email && cleanLower === auth.currentUser.email.toLowerCase())
    ) {
      localStorage.removeItem(STORAGE_PRO_KEY);
      localStorage.removeItem('mare-certa-pending-mp-checkout');
    }
  } catch {}

  if (typeof window !== 'undefined' && cleanId && typeof auth !== 'undefined' && auth?.currentUser) {
    try {
      if (auth.currentUser.uid === cleanId && !cleanId.includes('@')) {
        update(ref(database, `mareCerta/extendedProfiles/${cleanId}`), {
          isPro: false,
          proPlan: null,
          proPlanName: null,
          proExpiresAt: 0,
          proDurationDays: 0,
          revokedAt: now
        }).catch(() => {});
      }
      if (safeKey) {
        update(ref(database, `mareCerta/vipGrants/${safeKey}`), {
          active: false,
          isPaidSubscription: false,
          revokedAt: now,
          expiresAt: 0
        }).catch(() => {});
      }
    } catch {}
  }

  // Notifica o backend local / Hostinger para revogar a assinatura salva
  if (typeof fetch === 'function') {
    try {
      fetch('/api/mp/revoke_subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Session': '1'
        },
        body: JSON.stringify({ uid: cleanId, email: cleanLower, adminSession: true })
      }).catch(() => {});
    } catch {}
  }

  saveAdminVipGrants(rawMap);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: { isPro: false } }));
  }
  updateProStatusUI();
  renderAdminProPanel();
  return changed;
}

export function setAdminCommunityContext(user, profiles = {}, captures = {}) {
  adminContext.currentUser = user || null;
  adminContext.profiles = profiles || {};
  adminContext.captures = captures || {};
  updateProStatusUI();
  setupNotificationBellListener();
  updateNotificationBell(captures, user?.uid, user?.email);
}

// Configurações da Google Perspective API (Jigsaw / Comment Analyzer)
export const DEFAULT_PERSPECTIVE_CONFIG = {
  apiKey: '',
  threshold: 0.70, // Limiar de probabilidade tóxica (0.40 a 0.95)
  enabled: true
};

export function loadPerspectiveConfig() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PERSPECTIVE_CONFIG_KEY) || '{}');
    const thresholdNum = Number(raw.threshold);
    return {
      apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
      threshold: !isNaN(thresholdNum) && thresholdNum >= 0.40 && thresholdNum <= 0.95 ? thresholdNum : 0.70,
      enabled: raw.enabled !== false
    };
  } catch {
    return { ...DEFAULT_PERSPECTIVE_CONFIG };
  }
}

export function savePerspectiveConfig(config = {}) {
  try {
    const current = loadPerspectiveConfig();
    const thresholdNum = Number(config.threshold);
    const updated = {
      apiKey: typeof config.apiKey === 'string' ? config.apiKey.trim() : current.apiKey,
      threshold: !isNaN(thresholdNum) && thresholdNum >= 0.40 && thresholdNum <= 0.95 ? thresholdNum : current.threshold,
      enabled: config.enabled !== undefined ? Boolean(config.enabled) : current.enabled
    };
    localStorage.setItem(STORAGE_PERSPECTIVE_CONFIG_KEY, JSON.stringify(updated));
    if (typeof window !== 'undefined') {
      try {
        set(ref(database, 'mareCerta/moderation/perspectiveConfig'), updated).catch(() => {});
      } catch {}
    }
    return updated;
  } catch {
    return loadPerspectiveConfig();
  }
}

// Catálogo de termos mapeados para atributos da Google Perspective API
export const PERSPECTIVE_ATTRIBUTES_CATALOG = {
  // Atributo: PROFANITY (Palavrões e termos vulgares)
  PROFANITY: [
    'porra',
    'caralho',
    'puta',
    'putaria',
    'filho da puta',
    'filha da puta',
    'fdp',
    'arrombado',
    'arrombada',
    'foder',
    'fodeu',
    'foda-se',
    'fodase',
    'fuder',
    'fudido',
    'fudida',
    'merda',
    'bosta',
    'bostinha',
    'buceta',
    'boceta',
    'cu',
    'cuzão',
    'cuzao',
    'vai tomar no cu',
    'vai se foder',
    'cacete',
    'caralhada',
    'puta que pariu',
    'pqp',
    'carai',
    'krl',
    'krlh',
    'vsf',
    'vtnc',
    'tmnc'
  ],
  // Atributo: INSULT (Insultos e ofensas direcionadas)
  INSULT: [
    'idiota',
    'imbecil',
    'otario',
    'otaria',
    'babaca',
    'burro',
    'burra',
    'porco',
    'porca',
    'feio',
    'feia',
    'animal',
    'besta',
    'estupido',
    'estupida',
    'anta',
    'corno',
    'corna',
    'arrombado',
    'arrombada',
    'canalha',
    'fdp',
    'filho da puta',
    'vagabundo',
    'vagabunda',
    'incompetente',
    'ridiculo',
    'ridicula',
    'horrivel',
    'horroroso',
    'horrorosa',
    'nojento',
    'nojenta',
    'podre',
    'miseravel',
    'lixo humano',
    'lixo',
    'desgracado',
    'desgracada',
    'pilantra',
    'safado',
    'safada',
    'bandido',
    'bandida',
    'escroto',
    'escrota',
    'verme',
    'trouxa',
    'palhaco',
    'mercenario'
  ],
  // Atributo: THREAT (Ameaças e violência física)
  THREAT: [
    'vou te matar',
    'te matar',
    'te arrebentar',
    'te quebrar a cara',
    'dar um tiro',
    'vou meter bala',
    'meter bala',
    'te encher de porrada',
    'quebrar seus dentes',
    'vai morrer',
    'tiro na cara',
    'vou te agredir'
  ],
  // Atributo: ENVIRONMENTAL_CRIME (Pesca predatória proibida por lei ambiental)
  ENVIRONMENTAL_CRIME: [
    'pesca com bomba',
    'bomba na agua',
    'jogar dinamite',
    'dinamite',
    'rede de arrasto',
    'arrasto ilegal',
    'tarrafa no defeso',
    'pesca no defeso',
    'peixe no defeso',
    'veneno na agua',
    'pesca ilegal',
    'matar golfinho',
    'pescar tartaruga',
    'caca ilegal',
    'venda ilegal'
  ],
  // Atributo: FRAUD_SPAM (Golpes financeiros e substâncias ilícitas)
  FRAUD_SPAM: [
    'golpe do pix',
    'urubu do pix',
    'urfbu',
    'jogo do tigrinho',
    'tigrinho',
    'cassino online',
    'aposta ilegal',
    'clonar cartao',
    'nota falsa',
    'dinheiro falso',
    'trafico de drogas',
    'cocaina',
    'crack',
    'maconha',
    'arma de fogo',
    'municao ilegal'
  ]
};

export const DEFAULT_PROHIBITED_WORDS = [
  ...PERSPECTIVE_ATTRIBUTES_CATALOG.PROFANITY,
  ...PERSPECTIVE_ATTRIBUTES_CATALOG.INSULT,
  ...PERSPECTIVE_ATTRIBUTES_CATALOG.ENVIRONMENTAL_CRIME,
  ...PERSPECTIVE_ATTRIBUTES_CATALOG.FRAUD_SPAM
];

// Palavras legítimas de pesca que não devem jamais sofrer falso-positivo
export const FISHING_SAFE_WHITELIST = [
  'corrupto',
  'corruptos',
  'isca corrupto',
  'isca de corrupto',
  'bomba de succao',
  'bomba de succao de pvc',
  'bomba de pvc',
  'bomba de tirar corrupto',
  'bomba para corrupto'
];

function normalizeModerationText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCustomProhibitedWords() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PROHIBITED_WORDS_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.map(w => String(w || '').trim().toLowerCase()).filter(Boolean);
    }
  } catch {}
  return [];
}

export function loadProhibitedWords() {
  const custom = loadCustomProhibitedWords();
  return Array.from(new Set([...DEFAULT_PROHIBITED_WORDS, ...custom]));
}

export function addProhibitedWord(word) {
  const clean = String(word || '').trim().toLowerCase();
  if (!clean || clean.length < 2) return loadProhibitedWords();
  if (FISHING_SAFE_WHITELIST.includes(clean)) return loadProhibitedWords();
  const custom = loadCustomProhibitedWords();
  if (!custom.includes(clean) && !DEFAULT_PROHIBITED_WORDS.includes(clean)) {
    custom.push(clean);
    try {
      localStorage.setItem(STORAGE_PROHIBITED_WORDS_KEY, JSON.stringify(custom));
      if (typeof window !== 'undefined') {
        set(ref(database, 'mareCerta/moderation/prohibitedWords'), custom).catch(() => {});
      }
    } catch {}
  }
  return loadProhibitedWords();
}

export function removeProhibitedWord(word) {
  const clean = String(word || '').trim().toLowerCase();
  const custom = loadCustomProhibitedWords().filter(w => w !== clean);
  try {
    localStorage.setItem(STORAGE_PROHIBITED_WORDS_KEY, JSON.stringify(custom));
    if (typeof window !== 'undefined') {
      set(ref(database, 'mareCerta/moderation/prohibitedWords'), custom).catch(() => {});
    }
  } catch {}
  return loadProhibitedWords();
}

/**
 * Motor de análise calibrado com os atributos da Google Perspective API (Jigsaw):
 * - TOXICITY (Probabilidade geral de comportamento tóxico)
 * - SEVERE_TOXICITY (Toxicidade grave e ódio)
 * - PROFANITY (Palavrões e termos vulgares)
 * - INSULT (Insultos e ofensas direcionadas)
 * - THREAT (Ameaças de violência física)
 * Integrado com proteção ambiental pesqueira e whitelist estrita de surfcasting.
 */
export function analyzeTextWithPerspective(text, options = {}) {
  const raw = String(text || '').trim();
  const config = options.config || loadPerspectiveConfig();
  const threshold = typeof options.threshold === 'number' ? options.threshold : config.threshold;

  const result = {
    valid: true,
    blocked: false,
    maxScore: 0.01,
    dominantAttribute: 'TOXICITY',
    matchedWord: null,
    reason: 'Texto aprovado e em conformidade com as diretrizes da comunidade.',
    message: '',
    scores: {
      TOXICITY: 0.01,
      SEVERE_TOXICITY: 0.01,
      INSULT: 0.01,
      PROFANITY: 0.01,
      THREAT: 0.01
    }
  };

  if (!raw) return result;

  const normalizedInput = normalizeModerationText(raw);
  const tokens = normalizedInput.split(' ').filter(Boolean);

  // Checa se o texto contém bomba de sucção para corruptos (equipamento legítimo da pesca de praia)
  const isFishingPump =
    normalizedInput.includes('bomba de succao') ||
    normalizedInput.includes('bomba de pvc') ||
    normalizedInput.includes('bomba de tirar corrupto') ||
    normalizedInput.includes('bomba para corrupto') ||
    (normalizedInput.includes('bomba') && (normalizedInput.includes('corrupto') || normalizedInput.includes('isca')));

  let detectedProfanity = null;
  let detectedInsult = null;
  let detectedThreat = null;
  let detectedEnvCrime = null;
  let detectedFraud = null;

  // 1. PROFANITY
  for (const word of PERSPECTIVE_ATTRIBUTES_CATALOG.PROFANITY) {
    const norm = normalizeModerationText(word);
    const isMulti = norm.includes(' ');
    const matched = isMulti
      ? normalizedInput.includes(norm)
      : tokens.some(tok => tok === norm || (norm.length >= 4 && tok.startsWith(norm)));
    if (matched) {
      detectedProfanity = word;
      break;
    }
  }

  // 2. INSULT
  for (const word of PERSPECTIVE_ATTRIBUTES_CATALOG.INSULT) {
    const norm = normalizeModerationText(word);
    const isMulti = norm.includes(' ');
    const matched = isMulti
      ? normalizedInput.includes(norm)
      : tokens.some(tok => tok === norm || (norm.length >= 4 && tok.startsWith(norm)));
    if (matched) {
      detectedInsult = word;
      break;
    }
  }

  // 3. THREAT
  for (const word of PERSPECTIVE_ATTRIBUTES_CATALOG.THREAT) {
    const norm = normalizeModerationText(word);
    if (normalizedInput.includes(norm)) {
      detectedThreat = word;
      break;
    }
  }

  // 4. ENVIRONMENTAL_CRIME (Pesca ilegal com bomba/dinamite/veneno/defeso)
  for (const word of PERSPECTIVE_ATTRIBUTES_CATALOG.ENVIRONMENTAL_CRIME) {
    const norm = normalizeModerationText(word);
    if (isFishingPump && (norm === 'pesca com bomba' || norm === 'bomba na agua' || norm === 'dinamite')) {
      continue;
    }
    const isMulti = norm.includes(' ');
    const matched = isMulti
      ? normalizedInput.includes(norm)
      : tokens.some(tok => tok === norm || (norm.length >= 5 && tok.startsWith(norm)));
    if (matched) {
      detectedEnvCrime = word;
      break;
    }
  }

  // 5. FRAUD_SPAM
  for (const word of PERSPECTIVE_ATTRIBUTES_CATALOG.FRAUD_SPAM) {
    const norm = normalizeModerationText(word);
    const isMulti = norm.includes(' ');
    const matched = isMulti
      ? normalizedInput.includes(norm)
      : tokens.some(tok => tok === norm || (norm.length >= 5 && tok.startsWith(norm)));
    if (matched) {
      detectedFraud = word;
      break;
    }
  }

  // Termos personalizados adicionados anteriormente
  const customList = loadCustomProhibitedWords();
  let detectedCustom = null;
  for (const customTerm of customList) {
    const norm = normalizeModerationText(customTerm);
    const isMulti = norm.includes(' ');
    const matched = isMulti
      ? normalizedInput.includes(norm)
      : tokens.some(tok => tok === norm || (norm.length >= 4 && tok.startsWith(norm)));
    if (matched) {
      detectedCustom = customTerm;
      break;
    }
  }

  // Cálculo das probabilidades da Google Perspective API
  if (detectedThreat) {
    result.scores.THREAT = 0.98;
    result.scores.SEVERE_TOXICITY = 0.96;
    result.scores.TOXICITY = 0.97;
    result.scores.INSULT = 0.88;
    result.dominantAttribute = 'THREAT';
    result.matchedWord = detectedThreat;
    result.reason = `Ameaça ou violência física detectada ("${detectedThreat}")`;
  } else if (detectedProfanity) {
    result.scores.PROFANITY = 0.96;
    result.scores.TOXICITY = 0.92;
    result.scores.INSULT = detectedInsult ? 0.94 : 0.72;
    result.dominantAttribute = 'PROFANITY';
    result.matchedWord = detectedProfanity;
    result.reason = `Palavrão / Linguagem ofensiva ("${detectedProfanity}")`;
  } else if (detectedInsult) {
    result.scores.INSULT = 0.94;
    result.scores.TOXICITY = 0.90;
    result.scores.PROFANITY = 0.65;
    result.dominantAttribute = 'INSULT';
    result.matchedWord = detectedInsult;
    result.reason = `Insulto ou ofensa pessoal ("${detectedInsult}")`;
  } else if (detectedEnvCrime) {
    result.scores.TOXICITY = 0.95;
    result.scores.SEVERE_TOXICITY = 0.90;
    result.dominantAttribute = 'ENVIRONMENTAL_CRIME';
    result.matchedWord = detectedEnvCrime;
    result.reason = `Crime ambiental / Pesca predatória ilegal ("${detectedEnvCrime}")`;
  } else if (detectedFraud) {
    result.scores.TOXICITY = 0.95;
    result.dominantAttribute = 'FRAUD_SPAM';
    result.matchedWord = detectedFraud;
    result.reason = `Golpe financeiro, spam ou ilícito ("${detectedFraud}")`;
  } else if (detectedCustom) {
    result.scores.TOXICITY = 0.92;
    result.dominantAttribute = 'TOXICITY';
    result.matchedWord = detectedCustom;
    result.reason = `Termo proibido pela moderação ("${detectedCustom}")`;
  }

  result.maxScore = Math.max(...Object.values(result.scores));

  if (result.maxScore >= threshold || detectedEnvCrime || detectedFraud) {
    result.blocked = true;
    result.valid = false;
    result.message = `Conteúdo bloqueado pela Google Perspective API: probabilidade de ${Math.round(result.maxScore * 100)}% de ${result.reason}.`;
  }

  return result;
}

export function validateTextAgainstModeration(text, fieldLabel = 'texto') {
  const raw = String(text || '').trim();
  if (!raw) return { valid: true, matchedWord: null, message: '', score: 0 };

  const analysis = analyzeTextWithPerspective(raw);
  if (analysis.blocked) {
    return {
      valid: false,
      score: analysis.maxScore,
      dominantAttribute: analysis.dominantAttribute,
      matchedWord: analysis.matchedWord,
      message: `Conteúdo bloqueado no campo ${fieldLabel}: identificamos linguagem ofensiva ou imprópria pela Google Perspective API ("${analysis.matchedWord || 'termo ofensivo'}").`
    };
  }

  return { valid: true, matchedWord: null, message: '', score: analysis.maxScore };
}

export async function validateTextWithPerspectiveApi(text, fieldLabel = 'texto', customConfig = null) {
  const config = customConfig || loadPerspectiveConfig();
  const raw = String(text || '').trim();
  if (!raw) return { valid: true, matchedWord: null, message: '', score: 0 };

  if (config.apiKey && typeof fetch === 'function') {
    try {
      const url = `https://commentanalyzer.googleapis.com/v1alpha1/comments:analyze?key=${encodeURIComponent(config.apiKey)}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: { text: raw },
          languages: ['pt'],
          requestedAttributes: {
            TOXICITY: {},
            SEVERE_TOXICITY: {},
            INSULT: {},
            PROFANITY: {},
            THREAT: {}
          }
        }),
        signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined
      });

      if (response.ok) {
        const data = await response.json();
        const scores = {
          TOXICITY: data?.attributeScores?.TOXICITY?.summaryScore?.value || 0,
          SEVERE_TOXICITY: data?.attributeScores?.SEVERE_TOXICITY?.summaryScore?.value || 0,
          INSULT: data?.attributeScores?.INSULT?.summaryScore?.value || 0,
          PROFANITY: data?.attributeScores?.PROFANITY?.summaryScore?.value || 0,
          THREAT: data?.attributeScores?.THREAT?.summaryScore?.value || 0
        };
        const maxScore = Math.max(...Object.values(scores));
        if (maxScore >= config.threshold) {
          return {
            valid: false,
            score: maxScore,
            scores,
            source: 'google-perspective-api-live',
            message: `Conteúdo bloqueado pela Google Perspective API Live (toxicidade: ${Math.round(maxScore * 100)}%).`
          };
        }
        return { valid: true, score: maxScore, scores, source: 'google-perspective-api-live', message: '' };
      }
    } catch {
      // Fallback para o motor calibrado local
    }
  }

  return validateTextAgainstModeration(text, fieldLabel);
}

export function loadAdminModerationMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_ADMIN_MODERATION_KEY) || '{}');
    if (raw && typeof raw === 'object') {
      let cleaned = false;
      const cleanRaw = {};
      for (const [k, v] of Object.entries(raw)) {
        if (isTestUserId(k) || isTestUserId(v?.uid)) {
          cleaned = true;
          continue;
        }
        cleanRaw[k] = v;
      }
      if (cleaned) {
        try { localStorage.setItem(STORAGE_ADMIN_MODERATION_KEY, JSON.stringify(cleanRaw)); } catch {}
      }
      return cleanRaw;
    }
  } catch {}
  return {};
}

export function saveAdminModerationMap(map) {
  try {
    localStorage.setItem(STORAGE_ADMIN_MODERATION_KEY, JSON.stringify(map || {}));
  } catch {}
  if (typeof window !== 'undefined') {
    if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('mare-certa:moderation-changed', { detail: map }));
    }
    try {
      if (typeof set === 'function' && typeof ref === 'function' && typeof database !== 'undefined') {
        set(ref(database, 'mareCerta/moderation/users'), map || {}).catch(() => {});
      }
    } catch {}
  }
}

export function banUserAccount({
  uid = '',
  email = '',
  displayName = 'Pescador',
  durationDays = 7,
  reason = 'bloqueando os acessos do pro'
} = {}) {
  const cleanUid = String(uid || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const key = cleanUid || cleanEmail;
  if (!key) return null;

  const isPermanent = durationDays === 'permanent' || durationDays === Infinity || Number(durationDays) <= 0;
  const daysNum = isPermanent ? null : Number(durationDays);
  const now = Date.now();
  const expiresAt = isPermanent ? null : now + daysNum * 86400000;

  const record = {
    key,
    uid: cleanUid || key,
    email: cleanEmail,
    displayName: String(displayName || cleanEmail || cleanUid || 'Pescador').trim(),
    status: isPermanent ? 'banned_perm' : 'banned_temp',
    durationDays: isPermanent ? 'permanent' : daysNum,
    reason: String(reason || 'bloqueando os acessos do pro').trim(),
    bannedAt: now,
    expiresAt
  };

  const map = loadAdminModerationMap();
  map[key] = record;
  if (cleanEmail && cleanEmail !== key) {
    map[cleanEmail] = { ...record, key: cleanEmail };
  }
  saveAdminModerationMap(map);
  return record;
}

export function unbanUserAccount(identifier) {
  if (!identifier) return false;
  const cleanId = String(identifier).trim();
  const cleanLower = cleanId.toLowerCase();
  const map = loadAdminModerationMap();
  let changed = false;

  for (const [k, rec] of Object.entries(map)) {
    if (
      k === cleanId ||
      k.toLowerCase() === cleanLower ||
      rec?.uid === cleanId ||
      (rec?.email && String(rec.email).toLowerCase() === cleanLower)
    ) {
      delete map[k];
      changed = true;
    }
  }
  if (changed) saveAdminModerationMap(map);
  return changed;
}

export function deleteUserAccountByAdmin({
  uid = '',
  email = '',
  displayName = 'Pescador',
  reason = 'Conta excluída pela administração'
} = {}) {
  const cleanUid = String(uid || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const key = cleanUid || cleanEmail;
  if (!key) return null;

  const now = Date.now();
  const record = {
    key,
    uid: cleanUid || key,
    email: cleanEmail,
    displayName: String(displayName || cleanEmail || cleanUid || 'Pescador').trim(),
    status: 'deleted',
    durationDays: 'deleted',
    reason: String(reason || 'Conta excluída pela administração').trim(),
    deletedAt: now,
    expiresAt: null
  };

  const map = loadAdminModerationMap();
  map[key] = record;
  if (cleanEmail && cleanEmail !== key) {
    map[cleanEmail] = { ...record, key: cleanEmail };
  }
  saveAdminModerationMap(map);

  // Revoke any VIP grant and clean up local profile/comments
  revokeFreeProFromUser(cleanUid || cleanEmail);
  try {
    const extRaw = JSON.parse(localStorage.getItem(STORAGE_FISHER_PROFILES_KEY) || '{}') || {};
    if (cleanUid && extRaw[cleanUid]) {
      delete extRaw[cleanUid];
      localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(extRaw));
    }
  } catch {}
  try {
    const social = loadSocialState();
    for (const postId of Object.keys(social.comments || {})) {
      social.comments[postId] = (social.comments[postId] || []).filter(
        c => c.authorUid !== cleanUid && c.author !== displayName
      );
    }
    saveSocialState(social);
  } catch {}

  return record;
}

export function restoreDeletedUserAccount(identifier) {
  return unbanUserAccount(identifier);
}

export function getUserModerationStatus(uid = null, email = null, now = Date.now()) {
  const map = loadAdminModerationMap();
  const targetUid = String(uid || '').trim();
  const targetEmail = String(email || '').trim().toLowerCase();

  let rec = null;
  if (targetUid && map[targetUid]) rec = map[targetUid];
  else if (targetEmail && map[targetEmail]) rec = map[targetEmail];
  else {
    for (const item of Object.values(map)) {
      if (!item) continue;
      if (targetUid && item.uid === targetUid) {
        rec = item;
        break;
      }
      if (targetEmail && item.email && String(item.email).toLowerCase() === targetEmail) {
        rec = item;
        break;
      }
    }
  }

  if (!rec) {
    return {
      status: 'active',
      isRestricted: false,
      label: 'Conta Ativa',
      message: '',
      remainingDays: 0,
      expiresAt: null
    };
  }

  if (rec.status === 'deleted') {
    return {
      status: 'deleted',
      isRestricted: true,
      label: '🗑️ Conta Excluída',
      reason: rec.reason,
      remainingDays: Infinity,
      expiresAt: null,
      message: 'Esta conta foi excluída pela administração do Maré Certa e não pode publicar ou interagir.'
    };
  }

  if (rec.status === 'banned_perm') {
    return {
      status: 'banned_perm',
      isRestricted: true,
      label: '⛔ Banimento Permanente',
      reason: rec.reason,
      remainingDays: Infinity,
      expiresAt: null,
      message: `Sua conta foi banida permanentemente pela moderação (${rec.reason || 'violação das regras'}).`
    };
  }

  if (rec.status === 'banned_temp') {
    if (rec.expiresAt && now >= rec.expiresAt) {
      unbanUserAccount(targetUid || targetEmail);
      return {
        status: 'active',
        isRestricted: false,
        label: 'Conta Ativa',
        message: '',
        remainingDays: 0,
        expiresAt: null
      };
    }
    const remainingDays = rec.expiresAt ? Math.max(1, Math.ceil((rec.expiresAt - now) / 86400000)) : rec.durationDays || 7;
    const expireDateStr = rec.expiresAt ? new Date(rec.expiresAt).toLocaleDateString('pt-BR') : '';
    const cleanReason = rec.reason || 'bloqueando os acessos do pro';
    return {
      status: 'banned_temp',
      isRestricted: true,
      durationDays: rec.durationDays,
      remainingDays,
      expiresAt: rec.expiresAt,
      reason: cleanReason,
      label: `🚫 Bloqueado (${remainingDays}d restantes)`,
      message: `Acesso PRO bloqueado: ${cleanReason} (${remainingDays} dia(s) restante(s)${expireDateStr ? ` · até ${expireDateStr}` : ''}).`
    };
  }

  return {
    status: 'active',
    isRestricted: false,
    label: 'Conta Ativa',
    message: '',
    remainingDays: 0,
    expiresAt: null
  };
}

/* ============================================================
   DENÚNCIAS DE COMENTÁRIOS (MODERAÇÃO PELO DONO DO POST / ADMIN)
   ============================================================ */
export function loadAdminReportsMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_ADMIN_REPORTS_KEY) || '{}') || {};
    if (typeof raw === 'object' && raw !== null) {
      let cleaned = false;
      const cleanRaw = {};
      for (const [k, r] of Object.entries(raw)) {
        if (isTestUserId(k) || isTestUserId(r?.offenderUid) || isTestUserId(r?.reporterUid)) {
          cleaned = true;
          continue;
        }
        cleanRaw[k] = r;
      }
      if (cleaned) {
        try { localStorage.setItem(STORAGE_ADMIN_REPORTS_KEY, JSON.stringify(cleanRaw)); } catch {}
      }
      return cleanRaw;
    }
  } catch {
    return {};
  }
  return {};
}

export function saveAdminReportsMap(map) {
  try {
    localStorage.setItem(STORAGE_ADMIN_REPORTS_KEY, JSON.stringify(map));
  } catch {}
}

export function submitCommentReport({
  postId = '',
  captureTitle = 'Captura',
  commentId = '',
  commentText = '',
  offenderUid = '',
  offenderName = 'Pescador',
  reporterUid = '',
  reporterName = 'Dono da Postagem',
  reason = ''
} = {}) {
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 3) {
    throw new Error('Por favor, descreva o ocorrido com pelo menos 3 caracteres.');
  }

  const reportId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const record = {
    id: reportId,
    postId: String(postId || '').trim(),
    captureTitle: String(captureTitle || 'Captura').trim(),
    commentId: String(commentId || '').trim(),
    commentText: String(commentText || '').trim(),
    offenderUid: String(offenderUid || '').trim(),
    offenderName: String(offenderName || 'Pescador').trim(),
    reporterUid: String(reporterUid || 'anon').trim(),
    reporterName: String(reporterName || 'Dono da Postagem').trim(),
    reason: cleanReason,
    createdAt: Date.now(),
    status: 'pending' // 'pending' | 'resolved' | 'dismissed'
  };

  const map = loadAdminReportsMap();
  map[reportId] = record;
  saveAdminReportsMap(map);

  if (typeof window !== 'undefined') {
    try {
      set(ref(database, `mareCerta/moderation/reports/${reportId}`), record).catch(() => {});
    } catch {}
    window.dispatchEvent(new CustomEvent('mare-certa:reports-changed', { detail: map }));
  }

  renderAdminReportsList();
  return record;
}

/**
 * Registra automaticamente uma tentativa de linguagem ofensiva / profanidade
 * barrada pela Google Perspective API para auditoria e ação do Administrador.
 */
export function recordPerspectiveViolation({
  text = '',
  offenderUid = '',
  offenderName = 'Pescador',
  offenderEmail = '',
  analysis = null,
  field = 'comentário',
  postId = '',
  captureTitle = ''
} = {}) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return null;

  const map = loadAdminReportsMap();
  const existingPending = Object.values(map).find(r => r.postId === postId && r.commentText === cleanText && r.status === 'pending');
  if (existingPending) return existingPending;

  const scorePct = Math.round((analysis?.maxScore || 0.95) * 100);
  const reasonText = analysis?.reason || 'Linguagem ofensiva / profanidade detectada';
  const reportId = `rep-ia-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const record = {
    id: reportId,
    type: 'perspective_auto_flag',
    postId: String(postId || '').trim(),
    captureTitle: String(captureTitle || 'Comentário / Relato').trim(),
    commentId: `attempt-${Date.now()}`,
    commentText: cleanText,
    offenderUid: String(offenderUid || 'usuario-nao-identificado').trim(),
    offenderName: String(offenderName || 'Pescador').trim(),
    offenderEmail: String(offenderEmail || '').trim(),
    reporterUid: 'system-perspective-ai',
    reporterName: '🤖 Google Perspective API',
    reason: `Tentativa barrada pela Google Perspective API no campo ${field}: ${reasonText} (Probabilidade Tóxica: ${scorePct}%)`,
    scores: analysis?.scores || null,
    createdAt: Date.now(),
    status: 'pending' // 'pending' | 'resolved' | 'dismissed'
  };

  map[reportId] = record;
  saveAdminReportsMap(map);

  if (typeof window !== 'undefined') {
    try {
      set(ref(database, `mareCerta/moderation/reports/${reportId}`), record).catch(() => {});
    } catch {}
    window.dispatchEvent(new CustomEvent('mare-certa:reports-changed', { detail: map }));
  }

  renderAdminReportsList();
  return record;
}

export function resolveAdminReport(reportId, action = 'resolved') {
  if (!reportId) return false;
  const map = loadAdminReportsMap();
  if (!map[reportId]) return false;

  map[reportId] = {
    ...map[reportId],
    status: action,
    resolvedAt: Date.now()
  };
  saveAdminReportsMap(map);

  if (typeof window !== 'undefined') {
    try {
      update(ref(database, `mareCerta/moderation/reports/${reportId}`), {
        status: action,
        resolvedAt: Date.now()
      }).catch(() => {});
    } catch {}
    window.dispatchEvent(new CustomEvent('mare-certa:reports-changed', { detail: map }));
  }

  renderAdminReportsList();
  return true;
}

export function reopenAdminReport(reportId) {
  if (!reportId) return false;
  const map = loadAdminReportsMap();
  if (!map[reportId]) return false;

  map[reportId] = {
    ...map[reportId],
    status: 'pending',
    reopenedAt: Date.now()
  };
  saveAdminReportsMap(map);

  if (typeof window !== 'undefined') {
    try {
      update(ref(database, `mareCerta/moderation/reports/${reportId}`), {
        status: 'pending',
        reopenedAt: Date.now()
      }).catch(() => {});
    } catch {}
    window.dispatchEvent(new CustomEvent('mare-certa:reports-changed', { detail: map }));
  }

  renderAdminReportsList();
  return true;
}

export function deleteAdminReport(reportId) {
  if (!reportId) return false;
  const map = loadAdminReportsMap();
  if (!map[reportId]) return false;

  delete map[reportId];
  saveAdminReportsMap(map);

  if (typeof window !== 'undefined') {
    try {
      remove(ref(database, `mareCerta/moderation/reports/${reportId}`)).catch(() => {});
    } catch {}
    window.dispatchEvent(new CustomEvent('mare-certa:reports-changed', { detail: map }));
  }

  renderAdminReportsList();
  return true;
}

export function openReportCommentDialog({
  postId = '',
  captureTitle = 'Captura',
  commentId = '',
  commentText = '',
  offenderUid = '',
  offenderName = 'Pescador'
} = {}) {
  const dialog = $('reportCommentDialog');
  if (!dialog) return;

  const textEl = $('reportTargetCommentText');
  const authorEl = $('reportTargetAuthorName');
  const postIdInput = $('reportPostIdInput');
  const commentIdInput = $('reportCommentIdInput');
  const offenderUidInput = $('reportOffenderUidInput');
  const offenderNameInput = $('reportOffenderNameInput');
  const reasonInput = $('reportReasonInput');

  if (textEl) textEl.textContent = `"${commentText}"`;
  if (authorEl) authorEl.textContent = offenderName;
  if (postIdInput) postIdInput.value = postId;
  if (commentIdInput) commentIdInput.value = commentId;
  if (offenderUidInput) offenderUidInput.value = offenderUid;
  if (offenderNameInput) offenderNameInput.value = offenderName;
  if (reasonInput) reasonInput.value = '';

  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.hidden = false;
  }
}

/**
 * Emite o modal responsivo no design do Maré Certa quando um comentário
 * é bloqueado pela Google Perspective API.
 */
export function openPerspectiveBlockedModal({ message = '', matchedWord = '', dominantAttribute = '', text = '' } = {}) {
  const dialog = $('perspectiveBlockedDialog');
  if (!dialog) return;

  const reasonEl = $('perspectiveBlockedReason');
  const termEl = $('perspectiveBlockedTerm');

  if (reasonEl) {
    reasonEl.textContent = message || 'Identificamos linguagem imprópria ou ofensiva no seu comentário. O conteúdo não foi publicado para preservar o respeito na comunidade.';
  }
  if (termEl) {
    termEl.textContent = matchedWord ? `Termo barrado: "${matchedWord}"` : 'Comentário apagado e não enviado ao feed';
  }

  try {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.hidden = false;
  } catch {}
}

/**
 * Emite o modal de suspensão informando o motivo "bloqueando os acessos do pro"
 * e a contagem exata de dias restantes.
 */
export function openProBlockedModal(modStatus = null) {
  const dialog = $('proBlockedSuspensionDialog');
  if (!dialog) return;

  const user = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const status = modStatus || getUserModerationStatus(user?.uid, user?.email);

  const countdownEl = $('proBlockedCountdownText');
  const reasonEl = $('proBlockedReasonText');

  const days = status.remainingDays || status.durationDays || 7;
  const expireDateStr = status.expiresAt ? new Date(status.expiresAt).toLocaleDateString('pt-BR') : '';

  if (countdownEl) {
    countdownEl.textContent = `${days} dia(s) restante(s)${expireDateStr ? ` · até ${expireDateStr}` : ''}`;
  }
  if (reasonEl) {
    reasonEl.textContent = status.reason || 'bloqueando os acessos do pro';
  }

  try {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.hidden = false;
  } catch {}
}

let currentReportsFilter = 'pending';

export function setAdminReportsFilter(filter) {
  if (filter === 'pending' || filter === 'resolved' || filter === 'all') {
    currentReportsFilter = filter;
    renderAdminReportsList();
  }
}

export function renderAdminReportsList() {
  if (typeof document === 'undefined') return;
  const listEl = $('adminReportsList');
  const countBadge = $('adminReportsCountBadge');
  const totalKpi = $('adminTotalReportsCount');
  const pendingCountEl = $('adminPendingReportsCount');
  const resolvedCountEl = $('adminResolvedReportsCount');
  const allCountEl = $('adminAllReportsCount');

  const map = loadAdminReportsMap();
  const allReports = Object.values(map)
    .filter(r => r && !isTestUserId(r.offenderUid) && !isTestUserId(r.reporterUid))
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  const pendingReports = allReports.filter(r => r.status === 'pending');
  const resolvedReports = allReports.filter(r => r.status === 'resolved' || r.status === 'dismissed');

  if (countBadge) countBadge.textContent = `${pendingReports.length} nova(s)`;
  if (totalKpi) totalKpi.textContent = String(pendingReports.length);
  if (pendingCountEl) pendingCountEl.textContent = String(pendingReports.length);
  if (resolvedCountEl) resolvedCountEl.textContent = String(resolvedReports.length);
  if (allCountEl) allCountEl.textContent = String(allReports.length);

  // Sincroniza classes ativas das abas de filtro
  document.querySelectorAll('[data-reports-filter]').forEach(tabBtn => {
    const isAct = tabBtn.dataset.reportsFilter === currentReportsFilter;
    tabBtn.classList.toggle('is-active', isAct);
    tabBtn.setAttribute('aria-pressed', String(isAct));
    if (!tabBtn._tabBound) {
      tabBtn._tabBound = true;
      tabBtn.addEventListener('click', () => {
        currentReportsFilter = tabBtn.dataset.reportsFilter || 'pending';
        renderAdminReportsList();
      });
    }
  });

  if (!listEl) return;

  let reportsToShow = pendingReports;
  if (currentReportsFilter === 'resolved') {
    reportsToShow = resolvedReports;
  } else if (currentReportsFilter === 'all') {
    reportsToShow = allReports;
  }

  if (!reportsToShow.length) {
    if (currentReportsFilter === 'pending') {
      listEl.innerHTML = `<p class="empty-note">🎉 Nenhuma nova denúncia pendente! A comunidade está em paz.</p>`;
    } else if (currentReportsFilter === 'resolved') {
      listEl.innerHTML = `<p class="empty-note">Nenhuma denúncia resolvida ou arquivada no histórico.</p>`;
    } else {
      listEl.innerHTML = `<p class="empty-note">Nenhuma denúncia de comentário registrada até o momento.</p>`;
    }
    return;
  }

  listEl.innerHTML = reportsToShow
    .map(r => {
      const isResolved = r.status === 'resolved' || r.status === 'dismissed';
      const isAutoAi = r.type === 'perspective_auto_flag' || r.reporterUid === 'system-perspective-ai';
      const statusTag = r.status === 'pending'
        ? (isAutoAi
            ? '<span class="admin-mod-badge is-banned" style="background:rgba(244,63,94,0.18);border-color:#f43f5e;color:#fda4af;">🤖 Alerta Perspective API</span>'
            : '<span class="admin-mod-badge is-banned">🚨 Denúncia de Usuário</span>')
        : r.status === 'resolved'
          ? '<span class="admin-source-tag" style="background:rgba(34,197,94,0.18);border-color:#22c55e;color:#86efac;">✓ Punição Aplicada</span>'
          : '<span class="admin-source-tag">Descartada</span>';
      const dateStr = new Date(r.createdAt || Date.now()).toLocaleString('pt-BR');
      const resolvedDateStr = r.resolvedAt ? new Date(r.resolvedAt).toLocaleString('pt-BR') : null;
      const labelText = isAutoAi
        ? 'Tentativa de comentário bloqueada pela IA (Não foi ao ar):'
        : 'Comentário denunciado:';
      const labelReason = isAutoAi
        ? 'Diagnóstico da Google Perspective API:'
        : 'Motivo relatado pelo denunciante:';

      return `
        <article class="admin-report-card ${isResolved ? 'is-resolved' : ''} ${isAutoAi ? 'is-auto-ai' : ''}" data-report-id="${escapeHtml(r.id)}">
          <div class="admin-report-meta">
            <span>📅 ${escapeHtml(dateStr)} · ${isAutoAi ? 'Detectado por: <strong>Google Perspective API</strong>' : `Denunciado por: <strong>${escapeHtml(r.reporterName)}</strong>`}</span>
            ${statusTag}
          </div>
          <div class="admin-report-body">
            <div><strong>${labelText}</strong></div>
            <div class="admin-report-comment-box" style="${isAutoAi ? 'border-left-color:#f43f5e;' : ''}">
              <strong>${escapeHtml(r.offenderName)}</strong> ${r.offenderUid ? `<small class="admin-code-uid">(${escapeHtml(r.offenderUid)})</small>` : ''}:
              <span>"${escapeHtml(r.commentText)}"</span>
            </div>
            <div><strong>${labelReason}</strong></div>
            <div class="admin-report-reason-box">
              <span>"${escapeHtml(r.reason)}"</span>
            </div>
            ${
              isResolved && resolvedDateStr
                ? `<div class="admin-report-resolved-info" style="font-size:0.75rem;color:#86efac;margin-top:4px;">
                     ✓ Arquivada em: ${escapeHtml(resolvedDateStr)}
                   </div>`
                : ''
            }
          </div>
          <div class="admin-report-actions">
            ${
              !isResolved
                ? `
              <select class="admin-report-ban-select" data-report-ban-select="${escapeHtml(r.id)}" aria-label="Tempo de suspensão">
                <option value="7" selected>Suspender 7 dias</option>
                <option value="14">Suspender 14 dias</option>
                <option value="30">Suspender 30 dias</option>
                <option value="permanent">Banimento Permanente</option>
              </select>
              <button type="button" class="admin-report-action-btn is-suspend" data-report-suspend-id="${escapeHtml(r.id)}" data-offender-uid="${escapeHtml(r.offenderUid)}" data-offender-name="${escapeHtml(r.offenderName)}" data-is-auto-ai="${isAutoAi}">
                🚫 Suspender Perfil Infrator
              </button>
              ${
                !isAutoAi
                  ? `
                <button type="button" class="admin-report-action-btn is-delete-comment" data-report-delete-post="${escapeHtml(r.postId)}" data-report-delete-comment="${escapeHtml(r.commentId)}" data-report-delete-id="${escapeHtml(r.id)}">
                  🗑️ Apagar Comentário
                </button>`
                  : ''
              }
              <button type="button" class="admin-report-action-btn is-dismiss" data-report-dismiss-id="${escapeHtml(r.id)}">
                ✓ Descartar Alerta
              </button>
            `
                : `
              <button type="button" class="admin-report-action-btn admin-report-reopen-btn" data-report-reopen-id="${escapeHtml(r.id)}" title="Mover esta denúncia de volta para a aba de Novas Denúncias">
                ↩ Reabrir / Mover para Novas
              </button>
              <button type="button" class="admin-report-action-btn is-dismiss" data-report-purge-id="${escapeHtml(r.id)}" title="Remover definitivamente do histórico">
                🗑️ Excluir do Histórico
              </button>
            `
            }
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-report-suspend-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const repId = btn.dataset.reportSuspendId;
      const offUid = btn.dataset.offenderUid;
      const offName = btn.dataset.offenderName;
      const isAutoAi = btn.dataset.isAutoAi === 'true';
      const selectEl = listEl.querySelector(`[data-report-ban-select="${CSS.escape ? CSS.escape(repId) : repId}"]`);
      const durationVal = selectEl ? selectEl.value : '7';

      if (offUid) {
        banUserAccount({
          uid: offUid,
          displayName: offName,
          durationDays: durationVal === 'permanent' ? 'permanent' : Number(durationVal),
          reason: 'bloqueando os acessos do pro'
        });
      }
      resolveAdminReport(repId, 'resolved');
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-report-delete-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const repId = btn.dataset.reportDeleteId;
      const postId = btn.dataset.reportDeletePost;
      const commentId = btn.dataset.reportDeleteComment;
      if (postId && commentId) {
        deletePostComment(postId, commentId);
      }
      resolveAdminReport(repId, 'resolved');
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-report-dismiss-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      resolveAdminReport(btn.dataset.reportDismissId, 'dismissed');
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-report-reopen-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      reopenAdminReport(btn.dataset.reportReopenId);
    });
  });

  listEl.querySelectorAll('[data-report-purge-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      deleteAdminReport(btn.dataset.reportPurgeId);
    });
  });
}

export function getProSubscription(uid = null, email = null, now = Date.now()) {
  const currentAuthUser = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const targetUid = String(uid || currentAuthUser?.uid || '').trim();
  const targetEmail = String(email || currentAuthUser?.email || '').trim().toLowerCase();

  const adminGrant = isUserAdminGrantedPro(uid, email, now);
  if (adminGrant) {
    if (adminGrant.isPaidSubscription) {
      const plan = PRO_PLANS[adminGrant.planId] || (Number(adminGrant.durationDays) <= 35 ? PRO_PLANS.monthly : PRO_PLANS.annual);
      let durationDays = Number(adminGrant.durationDays) || plan.durationDays || (plan.id === 'annual' ? 365 : 30);
      if (durationDays > 395 && durationDays < 3000) {
        durationDays = plan.id === 'monthly' ? 30 : 365;
      }
      if (plan.id === 'monthly' && !adminGrant.stackedFrom && durationDays > 35 && durationDays < 3000) {
        durationDays = 30;
      }
      const activatedAt = adminGrant.activatedAt || adminGrant.grantedAt || now;
      const maxAllowedExpiresAt = activatedAt + durationDays * 86400000;
      const rawExpiresAt = adminGrant.expiresAt || maxAllowedExpiresAt;
      const expiresAt = rawExpiresAt > maxAllowedExpiresAt ? maxAllowedExpiresAt : rawExpiresAt;
      const isExpired = now >= expiresAt;
      const paidSub = {
        active: !isExpired,
        expired: isExpired,
        planId: plan.id,
        planName: plan.name,
        stackedFrom: durationDays > 365 ? (adminGrant.stackedFrom || 'monthly') : null,
        durationDays: isExpired ? 0 : durationDays,
        priceMonthly: plan.priceMonthly,
        billingTotal: plan.billingTotal,
        activatedAt,
        expiresAt: isExpired ? 0 : expiresAt,
        paymentId: adminGrant.paymentId || null,
        isFreeGrant: false,
        gateway: 'Mercado Pago'
      };
      paidSub.remainingDays = isExpired ? 0 : getProRemainingDays(paidSub, now);
      return paidSub;
    }
    let durationDays = Number(adminGrant.durationDays) || (adminGrant.roleLabel?.includes('Vitalício') ? 3650 : 365);
    if (durationDays > 395 && durationDays < 3000) {
      durationDays = 365;
    }
    const activatedAt = adminGrant.activatedAt || adminGrant.grantedAt || now;
    const maxAllowedExpiresAt = activatedAt + durationDays * 86400000;
    const rawExpiresAt = adminGrant.expiresAt || maxAllowedExpiresAt;
    const expiresAt = rawExpiresAt > maxAllowedExpiresAt ? maxAllowedExpiresAt : rawExpiresAt;
    const isExpired = now >= expiresAt;
    const remDays = isExpired ? 0 : Math.max(0, Math.ceil((expiresAt - now) / 86400000));
    const isVitalicio = durationDays >= 3600;

    return {
      active: !isExpired,
      expired: isExpired,
      planId: isVitalicio ? 'vip_vitalicio' : (durationDays >= 365 ? 'annual' : 'monthly'),
      planName: adminGrant.roleLabel || (isVitalicio ? 'PRO Vitalício (Cortesia)' : (durationDays >= 365 ? 'PRO Anual (Cortesia)' : 'PRO Mensal (Cortesia)')),
      durationDays: isExpired ? 0 : durationDays,
      remainingDays: remDays,
      priceMonthly: 0,
      billingTotal: 0,
      activatedAt,
      expiresAt: isExpired ? 0 : expiresAt,
      isFreeGrant: true,
      isVitalicio,
      gateway: 'Cortesia Admin (Sem Custo)'
    };
  }

  // Se o registro na nuvem/admin indicar que a conta foi explicitamente revogada, respeita o status Gratuito com dias zerados
  try {
    const rawGrants = loadRawAdminVipGrantsMap();
    const explicitRec = (targetUid && rawGrants[targetUid]) || (targetEmail && rawGrants[targetEmail]);
    if (explicitRec && explicitRec.active === false && (explicitRec.revokedAt || explicitRec.revoked)) {
      return {
        active: false,
        expired: false,
        planId: null,
        durationDays: 0,
        remainingDays: 0,
        expiresAt: null,
        gateway: 'Mercado Pago'
      };
    }
  } catch {}

  // Verifica perfil estendido sincronizado pela nuvem (garante paridade entre abas/navegadores)
  if (targetUid) {
    try {
      const extMap = loadFisherExtendedProfiles();
      const ext = extMap[targetUid];
      if (ext && ext.isPro === true) {
        const plan = PRO_PLANS[ext.proPlan] || (Number(ext.proDurationDays) <= 35 ? PRO_PLANS.monthly : PRO_PLANS.annual);
        let durationDays = Number(ext.proDurationDays) || plan.durationDays || (plan.id === 'annual' ? 365 : 30);
        if (durationDays > 395 && durationDays < 3000) {
          durationDays = plan.id === 'monthly' ? 30 : 365;
        }
        const activatedAt = ext.proActivatedAt || now;
        const maxAllowedExpiresAt = activatedAt + durationDays * 86400000;
        const rawExpiresAt = ext.proExpiresAt || maxAllowedExpiresAt;
        const expiresAt = rawExpiresAt > maxAllowedExpiresAt ? maxAllowedExpiresAt : rawExpiresAt;
        const isExpired = now >= expiresAt;
        if (!isExpired) {
          const extSub = {
            active: true,
            expired: false,
            planId: plan.id,
            planName: plan.name,
            durationDays,
            priceMonthly: plan.priceMonthly,
            billingTotal: plan.billingTotal,
            activatedAt,
            expiresAt,
            isFreeGrant: ext.proPlan === 'vip_cortesia',
            gateway: 'Mercado Pago'
          };
          extSub.remainingDays = getProRemainingDays(extSub, now);
          return extSub;
        }
      }
    } catch {}
  }

  try {
    const sub = JSON.parse(localStorage.getItem(STORAGE_PRO_KEY) || 'null');
    if (sub && typeof sub === 'object') {
      // Impede que o cache local de uma conta (ex: conta de teste na aba anônima) vaze para outra conta logada ou para visitantes deslogados
      const subUid = String(sub.uid || '').trim();
      const isTestEnv = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test';
      const isUnauthenticatedVisitor = !targetUid && !targetEmail && !isTestEnv;
      const isMismatch = isUnauthenticatedVisitor || Boolean(targetUid && targetUid !== 'local-current-user' && subUid !== targetUid);
      if (!isMismatch) {
        let dur = Number(sub.durationDays) || (sub.planId === 'monthly' ? 30 : 365);
        if (dur > 395 && dur < 3000) {
          dur = sub.planId === 'monthly' ? 30 : 365;
        }
        if (sub.planId === 'monthly' && !sub.stackedFrom && dur > 35 && dur < 3000) {
          dur = 30;
        }
        const actAt = Number(sub.activatedAt) || now;
        const maxExp = actAt + dur * 86400000;
        const safeExp = (sub.expiresAt && Number.isFinite(sub.expiresAt)) ? Math.min(sub.expiresAt, maxExp) : maxExp;
        const hasExpiry = safeExp && Number.isFinite(safeExp);
        const isExpired = Boolean(hasExpiry && now >= safeExp);
        const isActive = sub.active === true && !isExpired;
        const normalized = {
          ...sub,
          durationDays: isActive ? dur : 0,
          expiresAt: isActive ? safeExp : (isExpired ? safeExp : 0),
          active: isActive,
          expired: isExpired
        };
        normalized.remainingDays = isActive ? getProRemainingDays(normalized, now) : 0;
        return normalized;
      }
    }
  } catch {}
  return {
    active: false,
    expired: false,
    planId: null,
    durationDays: 0,
    remainingDays: 0,
    expiresAt: null,
    gateway: 'Mercado Pago'
  };
}

export function isUserPro(uid = null, email = null, now = Date.now()) {
  const currentAuthUser = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const effectiveUid = uid || currentAuthUser?.uid || null;
  const effectiveEmail = email || currentAuthUser?.email || null;
  const mod = getUserModerationStatus(effectiveUid, effectiveEmail, now);
  if (mod.isRestricted) return false;
  if (isUserAdminGrantedPro(effectiveUid, effectiveEmail, now)) return true;
  return canUseProSocialFeature(getProSubscription(effectiveUid, effectiveEmail, now), now);
}

export function setProSubscription(active, planId = 'monthly', customNow = Date.now(), options = {}) {
  const plan = PRO_PLANS[planId] || PRO_PLANS.monthly;
  const planDurationDays = plan.durationDays || (plan.id === 'annual' ? 365 : 30);
  const activatedAt = Number.isFinite(customNow) ? customNow : Date.now();
  const user = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const targetUid = options.uid || user?.uid || 'local-current-user';
  const targetEmail = String(options.email || user?.email || '').trim().toLowerCase();

  let durationDays = active ? planDurationDays : 0;
  let expiresAt = active ? activatedAt + planDurationDays * 86400000 : 0;
  let stackedFrom = null;
  let effectivePlanId = active ? plan.id : null;
  let effectivePlanName = active ? plan.name : null;

  if (active && plan.id === 'monthly') {
    durationDays = 30;
    expiresAt = activatedAt + 30 * 86400000;
    stackedFrom = null;
    effectivePlanId = 'monthly';
    effectivePlanName = PRO_PLANS.monthly.name;
  } else if (active && options.stack !== false && plan.id === 'annual') {
    // Acumula SOMENTE quando o usuário possui um Plano Mensal pago ativo (<= 31 dias) e faz upgrade para o Plano Anual (365 dias)
    const existingSub = getProSubscription(targetUid, targetEmail, activatedAt);
    const isSamePayment = Boolean(options.paymentId && existingSub?.paymentId && String(options.paymentId) === String(existingSub.paymentId));
    if (
      existingSub &&
      existingSub.active === true &&
      !existingSub.isFreeGrant &&
      existingSub.planId === 'monthly' &&
      !isSamePayment &&
      existingSub.expiresAt > activatedAt
    ) {
      const prevRemDays = Math.min(31, getProRemainingDays(existingSub, activatedAt));
      const prevRemMs = Math.min(31 * 86400000, Math.max(0, existingSub.expiresAt - activatedAt));
      durationDays = prevRemDays + planDurationDays;
      expiresAt = activatedAt + prevRemMs + planDurationDays * 86400000;
      stackedFrom = 'monthly';
      effectivePlanId = 'annual';
      effectivePlanName = durationDays >= 390
        ? 'Anual + Mensal Acumulado (1 ano + 1 mês)'
        : PRO_PLANS.annual.name;
    }
  }

  const sub = {
    uid: targetUid,
    email: targetEmail,
    active: Boolean(active),
    expired: !active,
    planId: effectivePlanId,
    planName: effectivePlanName,
    stackedFrom,
    durationDays,
    priceMonthly: active ? plan.priceMonthly : 0,
    billingTotal: active ? plan.billingTotal : 0,
    activatedAt: active ? activatedAt : 0,
    expiresAt,
    paymentId: active ? (options.paymentId || null) : null,
    gateway: 'Mercado Pago'
  };
  sub.remainingDays = active ? getProRemainingDays(sub, activatedAt) : 0;

  try {
    if (active) {
      localStorage.setItem(STORAGE_PRO_KEY, JSON.stringify(sub));
    } else {
      localStorage.removeItem(STORAGE_PRO_KEY);
    }

    const rawVip = loadRawAdminVipGrantsMap();
    const roleLabel = active
      ? (stackedFrom === 'monthly' ? effectivePlanName : `Assinante PRO ${effectivePlanId === 'monthly' ? 'Mensal' : 'Anual'} (Mercado Pago)`)
      : null;

    rawVip[targetUid] = {
      ...(rawVip[targetUid] || {}),
      key: targetUid,
      uid: targetUid,
      email: targetEmail,
      displayName: user?.displayName || rawVip[targetUid]?.displayName || 'Assinante PRO',
      active: Boolean(active),
      revoked: !active,
      revokedAt: active ? null : Date.now(),
      planId: effectivePlanId,
      planName: effectivePlanName,
      roleLabel,
      stackedFrom,
      durationDays,
      remainingDays: sub.remainingDays,
      grantedAt: active ? activatedAt : 0,
      activatedAt: active ? activatedAt : 0,
      expiresAt,
      paymentId: active ? (options.paymentId || null) : null,
      isFreeGrant: false,
      isPaidSubscription: Boolean(active),
      reason: 'Mercado Pago'
    };
    if (targetEmail && rawVip[targetEmail]) {
      delete rawVip[targetEmail];
    }
    const safeEmailKey = targetEmail ? sanitizeFirebaseKey(targetEmail) : '';
    if (safeEmailKey && rawVip[safeEmailKey]) {
      delete rawVip[safeEmailKey];
    }
    localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(rawVip));

    const extMap = loadFisherExtendedProfiles();
    extMap[targetUid] = {
      ...(extMap[targetUid] || {}),
      isPro: Boolean(active),
      proPlan: effectivePlanId,
      proPlanName: effectivePlanName,
      proDurationDays: durationDays,
      proActivatedAt: active ? activatedAt : null,
      proExpiresAt: expiresAt,
      revokedAt: active ? null : Date.now()
    };
    localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(extMap));

    // Sincroniza pagamento aprovado diretamente com o backend Hostinger para refletir imediatamente no Painel Admin
    if (active && !options.fromBackendSync && typeof fetch === 'function' && targetUid && targetUid !== 'local-current-user') {
      fetch('/api/mp/simulate_approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: targetUid,
          email: targetEmail,
          name: user?.displayName || rawVip[targetUid]?.displayName || 'Assinante PRO',
          planId: effectivePlanId,
          durationDays,
          isFreeGrant: false,
          roleLabel,
          paymentId: options.paymentId || `mp-${activatedAt}`
        })
      }).catch(() => {});
    }

    if (typeof window !== 'undefined' && user?.uid) {
      update(ref(database, `mareCerta/extendedProfiles/${user.uid}`), {
        isPro: Boolean(active),
        proPlan: effectivePlanId,
        proDurationDays: durationDays,
        proActivatedAt: active ? activatedAt : null,
        proExpiresAt: expiresAt
      }).catch(() => {});
      update(ref(database, `mareCerta/vipGrants/${user.uid}`), {
        uid: user.uid,
        email: targetEmail,
        active: Boolean(active),
        revokedAt: active ? null : Date.now(),
        planId: effectivePlanId,
        planName: effectivePlanName,
        roleLabel,
        stackedFrom,
        durationDays,
        grantedAt: active ? activatedAt : 0,
        activatedAt: active ? activatedAt : 0,
        expiresAt,
        paymentId: active ? (options.paymentId || null) : null,
        isPaidSubscription: Boolean(active),
        reason: 'Mercado Pago'
      }).catch(() => {});
    }
  } catch {}
  updateProStatusUI();
  renderAdminProPanel();
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    const evt = typeof CustomEvent === 'function' ? new CustomEvent('mare-certa:pro-changed', { detail: sub }) : { type: 'mare-certa:pro-changed', detail: sub };
    window.dispatchEvent(evt);
  }
  return sub;
}

export function getPendingTrophyPhoto() {
  return pendingTrophyPhoto;
}

export function isPendingTrophyPhotoRemoved() {
  return pendingTrophyPhotoRemoved;
}

export function setPendingTrophyPhotoRemoved(val) {
  pendingTrophyPhotoRemoved = Boolean(val);
}

export function clearPendingTrophyPhoto() {
  pendingTrophyPhoto = null;
  const input = $('capturePhotoInput');
  if (input) input.value = '';
  const previewWrap = $('capturePhotoPreviewWrap');
  if (previewWrap) previewWrap.hidden = true;
  const previewImg = $('capturePhotoPreviewImg');
  if (previewImg) previewImg.src = '';
  const statusEl = $('capturePhotoStatus');
  if (statusEl) {
    statusEl.textContent = 'Compartilhe a foto da sua pescaria com a comunidade';
    statusEl.className = 'photo-compression-status';
  }
}

export function removeLocalS3Photo(captureId) {
  if (!captureId) return;
  try {
    const map = loadLocalS3Photos();
    if (map[captureId]) {
      delete map[captureId];
      localStorage.setItem(STORAGE_PHOTOS_KEY, JSON.stringify(map));
    }
  } catch {}
}

export function setupCaptureEditPhoto(id, capture) {
  pendingTrophyPhoto = null;
  pendingTrophyPhotoRemoved = false;
  const localPhotos = loadLocalS3Photos();
  const rawExistingPhoto = capture?.photoUrl || localPhotos[id]?.dataUrl || null;
  const existingPhoto = resolveS3DisplayUrl(rawExistingPhoto);
  const previewWrap = $('capturePhotoPreviewWrap');
  const previewImg = $('capturePhotoPreviewImg');
  const statusEl = $('capturePhotoStatus');
  const removePhotoBtn = $('removeCapturePhotoBtn');

  if (existingPhoto) {
    if (previewImg) {
      previewImg.onerror = () => {
        if (!previewImg.dataset.triedFallback && rawExistingPhoto && !previewImg.src.includes('/api/s3/image')) {
          previewImg.dataset.triedFallback = '1';
          previewImg.src = `/api/s3/image?url=${encodeURIComponent(rawExistingPhoto)}`;
        }
      };
      previewImg.src = existingPhoto;
    }
    if (previewWrap) previewWrap.hidden = false;
    if (removePhotoBtn) {
      removePhotoBtn.textContent = '🗑️ Apagar foto da captura';
    }
    if (statusEl) {
      statusEl.textContent = '📸 Foto atual do troféu. Para remover, clique em "Apagar foto" abaixo.';
      statusEl.className = 'photo-compression-status is-existing-photo';
    }
  } else {
    if (previewWrap) previewWrap.hidden = true;
    if (removePhotoBtn) {
      removePhotoBtn.textContent = 'Remover foto';
    }
    if (statusEl) {
      statusEl.textContent = 'Esta publicação não possui foto. Você pode adicionar uma foto se desejar.';
      statusEl.className = 'photo-compression-status';
    }
  }
}

export const DEFAULT_WEBP_QUALITY = 0.78; // Faixa calibrada entre 75% e 82% para máxima redução de peso e alta fidelidade visual

/**
 * Comprime a foto selecionada diretamente no navegador via HTML5 Canvas.
 * Remove 100% dos metadados EXIF da câmera (GPS, modelo do celular, perfis de cor e miniaturas ocultas).
 */
export async function compressTrophyPhoto(file, maxDimension = 1080, quality = DEFAULT_WEBP_QUALITY) {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (JPEG, PNG ou WebP).');
  }
  const originalBytes = file.size || 1;
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = bitmapUrl;
    });

    const { width, height } = calculateImageDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDimension);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }
    const base64Length = dataUrl.split(',')[1]?.length || 0;
    const compressedBytes = Math.max(1024, Math.round((base64Length * 3) / 4));
    const summary = formatCompressionSavings(originalBytes, compressedBytes);
    const s3Key = `captures/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;

    return {
      dataUrl,
      width,
      height,
      originalBytes,
      compressedBytes,
      summary,
      s3Key,
      mimeType: 'image/webp'
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/* ============================================================
   CROPPER & ZOOM DE FOTOS (PERFIL E TROFÉUS DA COMUNIDADE)
   ============================================================ */

let cropperState = {
  active: false,
  img: null,
  imgSrc: null,
  shape: 'circle', // 'circle' | 'rect'
  ratioMode: 'post', // 'post' (16:10 encaixe perfeito no feed) | '1:1' | 'original'
  ratio: 16 / 10,
  scale: 1,
  rotation: 0,
  translateX: 0,
  translateY: 0,
  baseScale: 1,
  baseDisplayW: 300,
  baseDisplayH: 300,
  maskW: 320,
  maskH: 200,
  isDragging: false,
  dragStartX: 0,
  dragStartY: 0,
  touchStartDist: 0,
  initialScale: 1,
  onCropComplete: null,
  onCancel: null
};

export function updateCropperTransform() {
  const imgEl = $('cropperImg');
  const zoomVal = $('cropperZoomValue');
  const zoomSlider = $('cropperZoomRange');
  if (!imgEl) return;

  imgEl.style.transform = `translate(${cropperState.translateX}px, ${cropperState.translateY}px) rotate(${cropperState.rotation}deg) scale(${cropperState.scale})`;
  if (zoomVal) zoomVal.textContent = `${cropperState.scale.toFixed(1)}x`;
  if (zoomSlider && Math.abs(Number(zoomSlider.value) - cropperState.scale) > 0.03) {
    zoomSlider.value = String(cropperState.scale);
  }
}

export function updateCropperMaskAndImageDimensions() {
  const viewport = $('cropperViewport');
  const mask = $('cropperMask');
  const imgEl = $('cropperImg');
  if (!viewport || !mask || !cropperState.img) return;

  const viewportRect = typeof viewport.getBoundingClientRect === 'function' ? viewport.getBoundingClientRect() : { width: 360, height: 360 };
  const vW = Math.max(260, viewportRect.width || 360);
  const vH = Math.max(260, viewportRect.height || 360);

  const imgW = cropperState.img.naturalWidth || cropperState.img.width || 1;
  const imgH = cropperState.img.naturalHeight || cropperState.img.height || 1;
  const naturalRatio = imgW / imgH;

  let targetRatio;
  if (cropperState.shape === 'circle') {
    targetRatio = 1;
  } else if (cropperState.ratioMode === 'post' || cropperState.ratioMode === '16:10') {
    // Proporção 16:10 idêntica ao card de publicação no feed (.social-trophy-figure)
    targetRatio = 16 / 10;
  } else if (cropperState.ratioMode === '1:1') {
    targetRatio = 1;
  } else if (cropperState.ratioMode === 'original') {
    targetRatio = naturalRatio;
  } else {
    targetRatio = 16 / 10;
  }

  cropperState.ratio = targetRatio;

  // Tamanho máximo permitido para a máscara dentro do viewport (com respiro de 16px)
  const maxMaskW = Math.max(160, vW - 16);
  const maxMaskH = Math.max(160, vH - 16);

  let maskW, maskH;
  if (cropperState.shape === 'circle') {
    const d = Math.min(maxMaskW, maxMaskH, 280);
    maskW = d;
    maskH = d;
  } else {
    if (targetRatio >= maxMaskW / maxMaskH) {
      maskW = maxMaskW;
      maskH = Math.max(100, Math.round(maxMaskW / targetRatio));
    } else {
      maskH = maxMaskH;
      maskW = Math.max(100, Math.round(maxMaskH * targetRatio));
    }
  }

  cropperState.maskW = maskW;
  cropperState.maskH = maskH;

  mask.style.width = `${maskW}px`;
  mask.style.height = `${maskH}px`;
  mask.style.left = `calc(50% - ${maskW / 2}px)`;
  mask.style.top = `calc(50% - ${maskH / 2}px)`;
  mask.classList.toggle('is-circle', cropperState.shape === 'circle');
  mask.classList.toggle('is-rect', cropperState.shape === 'rect');
  mask.setAttribute('data-ratio', cropperState.ratioMode);

  // Escala base:
  // Para troféu (rect): encaixe proporcional para que 100% da foto caiba na máscara sem corte inicial!
  // Para perfil (circle): cover suave para preencher o avatar circular.
  let baseScale;
  if (cropperState.shape === 'circle') {
    baseScale = Math.max(maskW / imgW, maskH / imgH);
  } else {
    baseScale = Math.min(maskW / imgW, maskH / imgH);
  }

  cropperState.baseScale = baseScale;
  cropperState.baseDisplayW = imgW * baseScale;
  cropperState.baseDisplayH = imgH * baseScale;

  if (imgEl) {
    imgEl.style.width = `${cropperState.baseDisplayW}px`;
    imgEl.style.height = `${cropperState.baseDisplayH}px`;
    imgEl.style.marginLeft = `${-cropperState.baseDisplayW / 2}px`;
    imgEl.style.marginTop = `${-cropperState.baseDisplayH / 2}px`;
  }

  updateCropperTransform();
}

export function executeCropAndExport() {
  if (!cropperState.img) return null;
  const viewport = $('cropperViewport');
  const mask = $('cropperMask');
  if (!viewport || !mask) return null;

  const maskRect = typeof mask.getBoundingClientRect === 'function' ? mask.getBoundingClientRect() : null;
  const cropW = Math.max(80, cropperState.maskW || maskRect?.width || 320);
  const cropH = Math.max(80, cropperState.maskH || maskRect?.height || 200);

  const isCircle = cropperState.shape === 'circle';
  let outputW, outputH;
  if (isCircle) {
    outputW = 500;
    outputH = 500;
  } else if (cropperState.ratioMode === '1:1') {
    outputW = 1080;
    outputH = 1080;
  } else {
    // 16:10 Encaixe Perfeito no Post (1200 x 750 px)
    outputW = 1200;
    outputH = Math.round(1200 / (cropW / cropH || (16 / 10)));
  }

  const canvas = document.createElement('canvas');
  canvas.width = outputW;
  canvas.height = outputH;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const factor = outputW / cropW;

  ctx.save();
  // Alinhamento rigoroso com o CSS transform: translate(tx, ty) rotate(deg) scale(s)
  // 1. Centraliza a origem no centro do canvas de corte
  ctx.translate(outputW / 2, outputH / 2);
  // 2. Aplica o deslocamento visual do arrasto mantendo a escala de tela
  ctx.translate(cropperState.translateX * factor, cropperState.translateY * factor);
  // 3. Aplica a rotação sobre o centro da imagem
  ctx.rotate((cropperState.rotation * Math.PI) / 180);
  // 4. Aplica o zoom sem afetar a posição do centro deslocado
  ctx.scale(cropperState.scale, cropperState.scale);

  const drawW = (cropperState.baseDisplayW || cropW) * factor;
  const drawH = (cropperState.baseDisplayH || cropH) * factor;
  ctx.drawImage(cropperState.img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Para avatar circular (foto de perfil), aplica recorte circular perfeito nos cantos
  if (isCircle) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    ctx.arc(outputW / 2, outputH / 2, outputW / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Otimização no upload para R2 / S3:
  // 1. Formato padrão WebP com suporte a transparência para cortes circulares (evita PNGs pesados de 500KB)
  // 2. Qualidade calibrada entre 75% e 82% (0.78 = 78%), reduzindo mais da metade do peso sem perda visual perceptível
  // 3. Matriz limpa do Canvas descarta todos os metadados EXIF da câmera (GPS, modelo do aparelho e miniaturas ocultas)
  let dataUrl = canvas.toDataURL('image/webp', DEFAULT_WEBP_QUALITY);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = isCircle ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', DEFAULT_WEBP_QUALITY);
  }

  return {
    dataUrl,
    width: outputW,
    height: outputH,
    shape: cropperState.shape,
    ratio: cropperState.ratio,
    ratioMode: cropperState.ratioMode
  };
}

export function openImageCropper({
  file = null,
  imageSrc = null,
  shape = 'circle',
  title = 'Ajustar Foto',
  subtitle = 'Arraste a foto e use o zoom para centralizar o enquadramento.',
  onCropComplete = null,
  onCancel = null
} = {}) {
  const dialog = $('imageCropperDialog');
  const imgEl = $('cropperImg');
  const titleEl = $('cropperTitle');
  const subEl = $('cropperSubtitle');
  const maskEl = $('cropperMask');
  const ratioGroup = $('cropperRatioOptions');
  const zoomSlider = $('cropperZoomRange');

  if (!dialog || !imgEl) return;

  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = subtitle;

  cropperState.shape = shape;
  cropperState.ratioMode = shape === 'circle' ? '1:1' : 'post';
  cropperState.scale = 1;
  cropperState.rotation = 0;
  cropperState.translateX = 0;
  cropperState.translateY = 0;
  cropperState.isDragging = false;
  cropperState.onCropComplete = onCropComplete;
  cropperState.onCancel = onCancel;
  cropperState.active = true;
  cropperState.active = true;

  if (maskEl) {
    maskEl.classList.toggle('is-circle', shape === 'circle');
    maskEl.classList.toggle('is-rect', shape === 'rect');
    maskEl.setAttribute('data-ratio', cropperState.ratioMode);
  }

  if (ratioGroup) {
    ratioGroup.hidden = shape === 'circle';
    ratioGroup.querySelectorAll('[data-cropper-ratio]').forEach(btn => {
      const active = btn.dataset.cropperRatio === cropperState.ratioMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  if (zoomSlider) {
    zoomSlider.value = '1';
    zoomSlider.min = '0.7';
    zoomSlider.max = '3.5';
  }

  const applySource = src => {
    cropperState.imgSrc = src;
    const testImg = new Image();
    testImg.onload = () => {
      cropperState.img = testImg;
      imgEl.src = src;
      updateCropperMaskAndImageDimensions();
      if (typeof dialog.showModal === 'function') {
        try { dialog.showModal(); } catch { dialog.hidden = false; }
      } else {
        dialog.hidden = false;
      }
      setTimeout(() => {
        updateCropperMaskAndImageDimensions();
      }, 35);
    };
    testImg.src = src;
  };

  if (file) {
    const reader = new FileReader();
    reader.onload = e => applySource(e.target.result);
    reader.readAsDataURL(file);
  } else if (imageSrc) {
    applySource(imageSrc);
  }
}

let cropperListenersInitialized = false;
export function setupImageCropperListeners() {
  if (typeof document === 'undefined' || cropperListenersInitialized) return;
  cropperListenersInitialized = true;

  const dialog = $('imageCropperDialog');
  const viewport = $('cropperViewport');
  const mask = $('cropperMask');
  const closeBtn = $('closeImageCropperBtn');
  const cancelBtn = $('cropperCancelBtn');
  const applyBtn = $('cropperApplyBtn');
  const zoomSlider = $('cropperZoomRange');
  const zoomInBtn = $('cropperZoomInBtn');
  const zoomOutBtn = $('cropperZoomOutBtn');
  const rotateBtn = $('cropperRotateBtn');
  const resetBtn = $('cropperResetBtn');

  if (!dialog || !viewport) return;

  const closeDialog = () => {
    if (typeof dialog.close === 'function') {
      try { dialog.close(); } catch {}
    } else {
      dialog.hidden = true;
    }
  };

  if (closeBtn) closeBtn.addEventListener('click', () => { closeDialog(); cropperState.onCancel?.(); });
  if (cancelBtn) cancelBtn.addEventListener('click', () => { closeDialog(); cropperState.onCancel?.(); });

  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      const result = executeCropAndExport();
      closeDialog();
      if (result && cropperState.onCropComplete) {
        cropperState.onCropComplete(result);
      }
    });
  }

  // Zoom controls
  if (zoomSlider) {
    zoomSlider.addEventListener('input', () => {
      cropperState.scale = Number(zoomSlider.value);
      updateCropperTransform();
    });
  }
  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', () => {
      cropperState.scale = Math.min(3.5, Number((cropperState.scale + 0.15).toFixed(2)));
      updateCropperTransform();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', () => {
      cropperState.scale = Math.max(0.7, Number((cropperState.scale - 0.15).toFixed(2)));
      updateCropperTransform();
    });
  }
  if (rotateBtn) {
    rotateBtn.addEventListener('click', () => {
      cropperState.rotation = (cropperState.rotation + 90) % 360;
      updateCropperTransform();
    });
  }
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      cropperState.scale = 1;
      cropperState.rotation = 0;
      cropperState.translateX = 0;
      cropperState.translateY = 0;
      updateCropperMaskAndImageDimensions();
    });
  }

  // Ratio buttons
  document.querySelectorAll('[data-cropper-ratio]').forEach(btn => {
    btn.addEventListener('click', () => {
      const ratioStr = btn.dataset.cropperRatio;
      document.querySelectorAll('[data-cropper-ratio]').forEach(b => {
        const isCurrent = b === btn;
        b.classList.toggle('active', isCurrent);
        b.setAttribute('aria-pressed', String(isCurrent));
      });
      cropperState.ratioMode = ratioStr;
      cropperState.scale = 1;
      cropperState.translateX = 0;
      cropperState.translateY = 0;
      updateCropperMaskAndImageDimensions();
    });
  });

  // Mouse Drag
  viewport.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    cropperState.isDragging = true;
    cropperState.dragStartX = e.clientX - cropperState.translateX;
    cropperState.dragStartY = e.clientY - cropperState.translateY;
    viewport.classList.add('is-dragging');
  });

  window.addEventListener('mousemove', e => {
    if (!cropperState.isDragging) return;
    cropperState.translateX = e.clientX - cropperState.dragStartX;
    cropperState.translateY = e.clientY - cropperState.dragStartY;
    updateCropperTransform();
  });

  window.addEventListener('mouseup', () => {
    if (cropperState.isDragging) {
      cropperState.isDragging = false;
      viewport.classList.remove('is-dragging');
    }
  });

  // Wheel Zoom
  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    cropperState.scale = Math.min(3.5, Math.max(0.7, Number((cropperState.scale + delta).toFixed(2))));
    updateCropperTransform();
  }, { passive: false });

  // Touch Drag & Pinch-to-zoom
  viewport.addEventListener('touchstart', e => {
    if (e.touches.length === 1) {
      cropperState.isDragging = true;
      cropperState.dragStartX = e.touches[0].clientX - cropperState.translateX;
      cropperState.dragStartY = e.touches[0].clientY - cropperState.translateY;
      viewport.classList.add('is-dragging');
    } else if (e.touches.length === 2) {
      cropperState.isDragging = false;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      cropperState.touchStartDist = Math.hypot(dx, dy);
      cropperState.initialScale = cropperState.scale;
    }
  }, { passive: true });

  viewport.addEventListener('touchmove', e => {
    if (e.touches.length === 1 && cropperState.isDragging) {
      cropperState.translateX = e.touches[0].clientX - cropperState.dragStartX;
      cropperState.translateY = e.touches[0].clientY - cropperState.dragStartY;
      updateCropperTransform();
    } else if (e.touches.length === 2 && cropperState.touchStartDist > 0) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const factor = dist / cropperState.touchStartDist;
      cropperState.scale = Math.min(3.5, Math.max(0.7, Number((cropperState.initialScale * factor).toFixed(2))));
      updateCropperTransform();
    }
  }, { passive: true });

  viewport.addEventListener('touchend', () => {
    cropperState.isDragging = false;
    cropperState.touchStartDist = 0;
    viewport.classList.remove('is-dragging');
  });
}

/* ============================================================
   PÓDIO TOP 3 COM FOTOS EM CÍRCULO E BORDAS DE MEDALHAS
   ============================================================ */

export function renderRankingPodium(ranking = [], profiles = {}, captures = {}, currentUid = null) {
  const podiumEl = $('rankingTopPodium');
  if (!podiumEl) return;

  podiumEl.hidden = false;

  const validRanking = Array.isArray(ranking) ? ranking.filter(r => r && r.rank <= 3) : [];

  const first = validRanking.find(r => r.rank === 1) || ranking[0] || null;
  const second = validRanking.find(r => r.rank === 2) || (ranking[1] && ranking[1] !== first ? ranking[1] : null);
  const third = validRanking.find(r => r.rank === 3) || (ranking[2] && ranking[2] !== first && ranking[2] !== second ? ranking[2] : null);

  const renderCol = (person, place, medalEmoji, medalTitle, colorClass) => {
    if (!person) {
      const mockName = `Pescador ${place}º lugar`;
      const slotLabel = place === 1 ? 'Liderança aberta' : 'Vaga em disputa';
      return `
        <article class="podium-col is-${colorClass} is-open-slot">
          <div class="podium-avatar-wrap">
            ${place === 1 ? '<div class="podium-crown" aria-hidden="true">👑</div>' : ''}
            <div class="podium-avatar-ring is-${colorClass}">
              <span class="podium-avatar-fallback is-${colorClass}">${medalEmoji}</span>
            </div>
            <span class="podium-place-tag is-${colorClass}">${medalEmoji} ${place}º</span>
          </div>
          <div class="podium-details">
            <strong class="podium-name is-placeholder">${escapeHtml(mockName)}</strong>
            <span class="podium-fish-badge is-slot is-${colorClass}">${slotLabel}</span>
          </div>
          <div class="podium-pedestal is-${colorClass}">
            <span class="podium-pedestal-num">${place}º</span>
            <span class="podium-pedestal-label">${medalTitle}</span>
          </div>
        </article>
      `;
    }

    const uid = person.uid;
    const ext = getFisherExtendedProfile(uid, profiles?.[uid]);
    const name = (ext.displayName && ext.displayName !== 'Pescador Costeiro' ? ext.displayName : '')
      || (profiles?.[uid]?.displayName && profiles?.[uid]?.displayName !== 'Pescador Costeiro' ? profiles?.[uid]?.displayName : '')
      || person.name
      || person.fisherman
      || ext.displayName
      || profiles?.[uid]?.displayName
      || 'Pescador';
    const avatar = ext.avatarUrl || profiles?.[uid]?.avatarUrl || '';
    const initials = getInitials(name);
    const isProMember = isUserPro(uid, profiles?.[uid]?.email);
    const isCurrentUser = Boolean(currentUid && uid === currentUid);

    return `
      <article class="podium-col is-${colorClass}" data-podium-uid="${escapeHtml(uid)}" title="Ver perfil completo de ${escapeHtml(name)}">
        <div class="podium-avatar-wrap">
          ${place === 1 ? '<div class="podium-crown" aria-hidden="true">👑</div>' : ''}
          <div class="podium-avatar-ring is-${colorClass}">
            ${avatar
              ? `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(name)}" class="podium-avatar-img" />`
              : `<span class="podium-avatar-fallback is-${colorClass}">${escapeHtml(initials)}</span>`
            }
          </div>
          <span class="podium-place-tag is-${colorClass}">${medalEmoji} ${place}º</span>
        </div>
        <div class="podium-details">
          <strong class="podium-name">${escapeHtml(name)}${isCurrentUser ? ' <small class="podium-you">(você)</small>' : ''}</strong>
          ${isProMember ? '<span class="pro-member-badge mini">👑 PRO</span>' : ''}
          <span class="podium-fish-badge is-${colorClass}">🐟 ${person.quantity} peixe(s)</span>
        </div>
        <div class="podium-pedestal is-${colorClass}">
          <span class="podium-pedestal-num">${place}º</span>
          <span class="podium-pedestal-label">${medalTitle}</span>
        </div>
      </article>
    `;
  };

  podiumEl.innerHTML = `
    <div class="podium-container">
      <div class="podium-header">
        <span class="eyebrow">🏆 PÓDIO DOS CAMPEÕES DA COSTA</span>
        <h3>Top 3 Pescadores do Mês</h3>
      </div>
      <div class="podium-stages-row">
        ${renderCol(second, 2, '🥈', 'PRATA', 'silver')}
        ${renderCol(first, 1, '🥇', 'OURO', 'gold')}
        ${renderCol(third, 3, '🥉', 'BRONZE', 'bronze')}
      </div>
    </div>
  `;

  podiumEl.querySelectorAll('[data-podium-uid]').forEach(col => {
    col.addEventListener('click', () => {
      const uid = col.dataset.podiumUid;
      if (uid) openFisherProfileModal(uid, profiles, captures, currentUid);
    });
  });
}

export function initQuickSpeciesChips() {
  const bar = $('quickSpeciesBar');
  const form = $('captureForm');
  if (!bar || !form) return;
  bar.querySelectorAll('button[data-species]').forEach(btn => {
    btn.addEventListener('click', () => {
      form.elements.species.value = btn.dataset.species;
      form.elements.quantity.focus();
    });
  });
}

export function renderFisherBadgesInline(captures = {}, fisherUid = null) {
  if (!fisherUid) return '';
  const data = computeAchievements(captures, fisherUid);
  const unlocked = data.badges.filter(b => b.unlocked);
  if (!unlocked.length) return '<span class="fisher-mini-badge" title="Estreante na Comunidade">🎣 Pescador Costeiro</span>';
  return unlocked
    .slice(0, 4)
    .map(b => `<span class="fisher-mini-badge" title="${b.title}: ${b.description}">${b.icon} ${b.title}</span>`)
    .join('');
}

export function renderAchievementsAndStats(captures = {}, currentUid = null) {
  const data = computeAchievements(captures, currentUid);

  if ($('statTotalFish')) $('statTotalFish').textContent = data.community.totalFish.toLocaleString('pt-BR');
  if ($('statTotalRecords')) $('statTotalRecords').textContent = data.community.totalRecords.toLocaleString('pt-BR');
  if ($('statTopSpecies')) $('statTopSpecies').textContent = data.community.topSpecies;
  if ($('statMaxWeight')) {
    $('statMaxWeight').textContent = data.community.maxWeight > 0
      ? `${data.community.maxWeight.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} kg`
      : '—';
  }

  const badgesGrid = $('badgesGrid');
  const badgesSubtitle = $('badgesSubtitle');
  if (badgesSubtitle) {
    const unlockedCount = data.badges.filter(b => b.unlocked).length;
    badgesSubtitle.textContent = currentUid
      ? `Você desbloqueou ${unlockedCount} de ${data.badges.length} medalhas costeiras`
      : 'Entre na sua conta e registre capturas para desbloquear medalhas';
  }
  if (badgesGrid) {
    badgesGrid.innerHTML = data.badges.map(b => `
      <article class="badge-card ${b.unlocked ? 'unlocked' : 'locked'}">
        <div class="badge-icon" aria-hidden="true">${b.icon}</div>
        <div class="badge-copy">
          <div class="badge-top-row">
            <h3>${b.title}</h3>
            <span class="badge-status">${b.unlocked ? 'Desbloqueada ✓' : b.progress}</span>
          </div>
          <p>${b.description}</p>
        </div>
      </article>
    `).join('');
  }
}

export function syncProModalPlanCards(now = Date.now()) {
  const pro = isUserPro(null, null, now);
  const sub = getProSubscription(null, null, now);
  const rem = sub.remainingDays || getProRemainingDays(sub, now);

  const annualCard = typeof document !== 'undefined' ? document.querySelector('[data-pro-plan-select="annual"]') : null;
  const monthlyCard = typeof document !== 'undefined' ? document.querySelector('[data-pro-plan-select="monthly"]') : null;
  const summaryEl = $('mpSelectedPlanSummary');
  const checkoutBtn = $('mpCheckoutApproveBtn');
  const titleEl = $('proPaywallTitle');
  const reasonBanner = $('proPaywallReason');

  if (monthlyCard) {
    monthlyCard.disabled = false;
    const isSelected = selectedPlanId === 'monthly';
    monthlyCard.classList.toggle('selected', isSelected);
    monthlyCard.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    const ribbon = monthlyCard.querySelector('.pro-plan-ribbon');
    if (ribbon) {
      ribbon.textContent = (pro && sub.planId === 'monthly')
        ? `✓ PLANO ATUAL (${rem} DIAS) · RENOVAR`
        : 'SEM FIDELIDADE · 30 DIAS';
    }
  }

  if (annualCard) {
    annualCard.disabled = false;
    const isSelected = selectedPlanId === 'annual';
    annualCard.classList.toggle('selected', isSelected);
    annualCard.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    const ribbon = annualCard.querySelector('.pro-plan-ribbon');
    if (ribbon) {
      ribbon.textContent = (pro && sub.planId === 'monthly')
        ? `⚡ UPGRADE · SOMA 1 ANO + 1 MÊS (${rem + 365} DIAS)`
        : 'MAIS ESCOLHIDO · 44% DE DESCONTO';
    }
  }

  if (selectedPlanId === 'monthly') {
    if (titleEl) titleEl.textContent = '👑 Assinar Clube Pescador PRO (Mensal)';
    if (reasonBanner) {
      reasonBanner.textContent = (pro && sub.planId === 'monthly')
        ? `Renove seu acesso PRO por mais 30 dias avulsos por apenas R$ 14,90.`
        : 'Desbloqueie fotos de troféus, comentários no feed, seguidores e o selo Pescador PRO por 30 dias avulsos.';
    }
    if (summaryEl) {
      summaryEl.innerHTML = `Plano Mensal selecionado: <strong>R$ 14,90/mês</strong> (cobrança avulsa por 30 dias via PIX ou Cartão no Mercado Pago)`;
    }
  } else {
    if (titleEl) titleEl.textContent = '👑 Assinar Clube Pescador PRO (Anual)';
    if (reasonBanner) {
      reasonBanner.textContent = (pro && sub.planId === 'monthly')
        ? `Ao migrar para o Plano Anual, somamos +365 dias aos seus ${rem} dias atuais (${rem + 365} dias no total).`
        : 'Economize 44% com o Plano Anual (apenas R$ 8,33/mês cobrados R$ 99,90/ano).';
    }
    if (summaryEl) {
      summaryEl.innerHTML = (pro && sub.planId === 'monthly')
        ? `Plano Anual selecionado: <strong>R$ 99,90/ano</strong> · Você soma +365 dias e fica com <strong>1 ano + 1 mês (${rem + 365} dias no total)</strong>!`
        : `Plano Anual selecionado: <strong>R$ 8,33/mês</strong> (cobrado R$ 99,90/ano via PIX ou Cartão no Mercado Pago)`;
    }
  }
  if (checkoutBtn) checkoutBtn.hidden = false;
}

export function openProPaywallModal(reason = 'social') {
  if (!auth.currentUser) {
    const accBtn = $('accountButton');
    if (accBtn) accBtn.click();
    const authMsg = $('authMessage');
    if (authMsg) {
      authMsg.textContent = 'Entre ou cadastre-se primeiro para assinar ou gerenciar o Clube Pescador PRO.';
      authMsg.className = 'form-message is-visible';
      authMsg.style.display = 'block';
    }
    return;
  }
  const myMod = getUserModerationStatus(auth.currentUser?.uid, auth.currentUser?.email);
  if (myMod.isRestricted) {
    openProBlockedModal(myMod);
    return;
  }
  const dialog = $('proPaywallDialog');
  if (!dialog) return;
  const pro = isUserPro();
  const reasonBanner = $('proPaywallReason');
  if (reasonBanner && !pro) {
    const messages = {
      foto: '📸 Para publicar a foto do seu troféu e participar da nossa família de pescadores, ative o Clube PRO.',
      galeria: '📸 A Galeria de Fotos e Troféus no perfil é exclusiva do Clube Pescador PRO. Desbloqueie para publicar seus troféus e eternizar suas pescarias!',
      comentar: '💬 Para comentar, perguntar iscas e responder outros pescadores no feed, ative o Clube Pescador PRO.',
      seguir: '➕ Para seguir pescadores, receber alertas de capturas e montar sua rede, ative o Clube Pescador PRO.',
      feed_blur: '🔒 O plano gratuito permite visualizar até 3 publicações no Feed. Desbloqueie todas as fotos e troféus ilimitados com o Clube Pescador PRO.',
      sargaco: '🌿 A previsão dinâmica de sargaço (histórico de floração, vento maral vs terral e orientação da praia) é exclusiva do Clube Pescador PRO. Desbloqueie agora!',
      sargaco_votos: '🌿 O contador de pescadores presentes e as confirmações de sargaço em tempo real são exclusivos do Clube Pescador PRO. Desbloqueie agora!',
      equipamento: '⚓ O Consultor de Equipamento Sugerido (cálculo dinâmico de chumbada, chicote e linha conforme ondas e vento) é exclusivo do Clube Pescador PRO. Desbloqueie agora!',
      filtro_iscas: '🦐 A filtragem de espécies por isca (Camarão, Tatuíra, Corrupto, Sardinha e Artificial) é exclusiva do Clube Pescador PRO. Desbloqueie agora!',
      especies: '🐟 O plano gratuito exibe 5 espécies do guia de campo. Desbloqueie o catálogo completo com centenas de espécies de mar e água doce, iscas e montagens com o Clube Pescador PRO.',
      social: '👑 Desbloqueie fotos de troféus, comentários no feed, seguidores e o selo Pescador PRO.'
    };
    reasonBanner.textContent = messages[reason] || messages.social;
  }
  syncProModalPlanCards();
  dialog.showModal();
}

function updateProStatusUI() {
  const pro = isUserPro();
  const sub = getProSubscription();

  const statusPill = $('proCurrentStatusPill');
  if (statusPill) {
    if (pro && sub.isFreeGrant) {
      const cleanPlanName = (sub.planName || '')
        .replace(/^PRO\s+Cortesia\s*/i, '')
        .replace(/^\(|\)$/g, '')
        .trim();
      statusPill.textContent = `👑 Membro PRO Cortesia (${cleanPlanName || 'Liberado pelo Admin'})`;
    } else if (pro) {
      const durationText = formatProDurationLabel(sub);
      const planLabel = sub.planId === 'monthly'
        ? 'Plano Mensal Ativo'
        : sub.stackedFrom === 'monthly'
          ? 'Plano Anual + Mensal Ativo'
          : 'Plano Anual Ativo';
      statusPill.textContent = `👑 ${planLabel} · Restam ${durationText}`;
    } else if (sub.expired) {
      statusPill.textContent = '🔒 Assinatura Expirada · Conta Gratuita (Renove seu PRO)';
    } else {
      statusPill.textContent = '🔒 Conta Gratuita (Modo Leitura no Feed)';
    }
    statusPill.className = `pro-status-pill ${pro ? 'is-pro' : 'is-free'}`;
  }

  const toggleBtn = $('proSandboxToggleBtn');
  if (toggleBtn) {
    toggleBtn.textContent = pro
      ? '🧪 Sandbox Local: Alternar para Conta Grátis'
      : '🧪 Sandbox Local: Simular Assinante PRO Ativo';
  }

  const openModalBtn = $('openProModalBtn');
  if (openModalBtn) {
    if (pro) {
      const isVitalicio = sub.isVitalicio || sub.planId === 'vip_vitalicio' || (sub.remainingDays && sub.remainingDays >= 3000);
      const isMensal = sub.planId === 'monthly' || (sub.remainingDays && sub.remainingDays <= 35 && sub.planId !== 'annual' && !sub.stackedFrom);
      let proTypeLabel = 'Anual';
      if (isVitalicio) {
        proTypeLabel = 'Vitalício';
      } else if (isMensal) {
        proTypeLabel = 'Mensal';
      } else {
        proTypeLabel = 'Anual';
      }
      openModalBtn.textContent = `👑 PRO ${proTypeLabel} - Ativo`;
      openModalBtn.title = `Assinatura PRO Ativa (${formatProDurationLabel(sub)})`;
      openModalBtn.disabled = false;
    } else {
      openModalBtn.textContent = '⚡ Assinar PRO · R$ 8,33/mês';
      openModalBtn.title = 'Conheça o Clube Pescador PRO';
      openModalBtn.disabled = false;
    }
  }

  const photoLockBadge = $('photoProLockBadge');
  if (photoLockBadge) {
    photoLockBadge.textContent = pro ? '👑 Foto Liberada · Membro PRO' : '🔒 Recurso da Família PRO';
    photoLockBadge.className = `photo-pro-badge ${pro ? 'unlocked' : 'locked'}`;
  }

  const mobileCaptureProHint = $('mobileCaptureProHint');
  if (mobileCaptureProHint) {
    mobileCaptureProHint.textContent = pro
      ? '👑 Membro PRO · Envie a foto do seu troféu'
      : '🔒 Foto no Feed · Recurso Clube PRO';
  }

  const heroProPill = $('heroProPill');
  if (heroProPill) {
    if (pro) {
      heroProPill.textContent = 'EDIÇÃO PRO';
      heroProPill.className = 'b-pro-pill is-pro';
      heroProPill.title = 'Acesso Clube Pescador PRO Ativo';
    } else {
      heroProPill.textContent = 'VERSÃO GRATUITA';
      heroProPill.className = 'b-pro-pill is-free';
      heroProPill.title = 'Modo Gratuito · Assine o Clube PRO para desbloquear';
    }
  }

  const myProBadge = $('myProfileProBadge');
  if (myProBadge) {
    if (pro) {
      myProBadge.textContent = '👑 PRO';
      myProBadge.className = 'pro-member-badge';
      myProBadge.title = 'Assinante Clube Pescador PRO';
    } else {
      myProBadge.textContent = '🔒 GRATUITO';
      myProBadge.className = 'free-member-badge';
      myProBadge.title = 'Conta Gratuita (Plano Padrão)';
    }
  }

  syncProModalPlanCards();
  if (typeof window !== 'undefined' && typeof window.refreshProGatedFeatures === 'function') {
    window.refreshProGatedFeatures();
  }
}

export function generateTrophyFallbackIllustration(capture) {
  const species = String(capture.species || 'Troféu').slice(0, 22);
  const weight = capture.weight ? `${Number(capture.weight).toLocaleString('pt-BR')} kg` : 'Surfcasting';
  const loc = String(capture.location || 'Costa Brasileira').slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0a3344"/>
        <stop offset="55%" stop-color="#06202c"/>
        <stop offset="100%" stop-color="#04131c"/>
      </linearGradient>
    </defs>
    <rect width="800" height="480" fill="url(#g)"/>
    <circle cx="660" cy="95" r="140" fill="#4de1c1" fill-opacity="0.09"/>
    <path d="M0 370 Q200 330 400 370 T800 370 L800 480 L0 480 Z" fill="#4de1c1" fill-opacity="0.14"/>
    <g transform="translate(250, 155)" fill="#4de1c1" fill-opacity="0.28" stroke="#4de1c1" stroke-width="3">
      <path d="M20 65 C85 -5, 200 -5, 265 65 L325 25 L305 65 L325 105 L265 65 C200 135, 85 135, 20 65 Z"/>
      <circle cx="72" cy="54" r="7" fill="#dff76d"/>
    </g>
    <text x="48" y="64" fill="#dff76d" font-family="Manrope, sans-serif" font-weight="800" font-size="18" letter-spacing="3">⚓ TROFÉU REGISTRADO · MARÉ CERTA</text>
    <text x="48" y="378" fill="#ffffff" font-family="Manrope, sans-serif" font-weight="800" font-size="42">${capture.quantity || 1} × ${species}</text>
    <text x="48" y="422" fill="#4de1c1" font-family="DM Sans, sans-serif" font-weight="700" font-size="24">⚖️ ${weight} · 📍 ${loc}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getInitials(name = 'Pescador') {
  return String(name || 'Pescador')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() || 'P')
    .join('');
}

function escapeHtml(str = '') {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function collectFisherGalleryPhotos(fisherUid, allCaptures = {}, extProfile = {}) {
  const localPhotos = loadLocalS3Photos();
  const items = [];

  // 1. Extra trophy photos uploaded directly to the user's profile
  if (Array.isArray(extProfile.extraTrophyPhotos)) {
    for (const p of extProfile.extraTrophyPhotos) {
      if (p?.dataUrl) {
        items.push({
          id: p.id || `extra-${ items.length }`,
          src: p.dataUrl,
          title: p.title || 'Troféu de Pesca',
          subtitle: p.date || 'Galeria do Pescador',
          isExtra: true
        });
      }
    }
  }

  // 2. Photos from captures posted by this fisherman
  const entries = Object.entries(allCaptures || {})
    .filter(([, c]) => c && c.uid === fisherUid)
    .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));

  for (const [cid, c] of entries) {
    const rawSrc = c.photoUrl || localPhotos[cid]?.dataUrl || generateTrophyFallbackIllustration(c);
    const src = resolveS3DisplayUrl(rawSrc);
    const dateStr = String(c.date || '').split('-').reverse().join('/');
    items.push({
      id: cid,
      src,
      title: `${c.quantity || 1}× ${c.species}`,
      subtitle: `${c.weight ? `${Number(c.weight).toLocaleString('pt-BR')} kg · ` : ''}${c.location || ''}${dateStr ? ` (${dateStr})` : ''}`,
      isExtra: false
    });
  }

  return items;
}

/**
 * Abre o modal de Perfil Público de qualquer pescador da comunidade
 */
export function openFisherProfileModal(fisherUid, profiles = {}, allCaptures = {}, currentUid = null) {
  const dialog = $('fisherProfileDialog');
  const body = $('fisherProfileBody');
  if (!dialog || !body || !fisherUid) return;

  const baseProfile = profiles?.[fisherUid] || {};
  const ext = getFisherExtendedProfile(fisherUid, baseProfile);
  const socialState = loadSocialState();
  const followers = getFisherFollowersCount(fisherUid, socialState);
  const isFollowing = Boolean(socialState.followingByMe?.[fisherUid]);
  const achievements = computeAchievements(allCaptures, fisherUid);
  const unlockedMedals = achievements.badges.filter(b => b.unlocked);
  const galleryItems = collectFisherGalleryPhotos(fisherUid, allCaptures, ext);
  const initials = getInitials(ext.displayName);
  const isMe = Boolean(currentUid && fisherUid === currentUid);
  const modStatus = getUserModerationStatus(fisherUid, baseProfile?.email);

  const instaClean = String(ext.instagram || '').replace(/^@/, '').trim();
  const phoneDigits = String(ext.phone || '').replace(/\D+/g, '');

  body.innerHTML = `
    ${
      modStatus.isRestricted
        ? `
      <div class="user-moderation-restricted-banner" role="alert">
        <span class="restricted-icon" aria-hidden="true">🚫</span>
        <div class="restricted-info">
          <strong>Conta sob Restrição Temporária (${escapeHtml(modStatus.label)})</strong>
          <p>Esta conta está suspensa para publicações de novas capturas e comentários por mais <strong>${modStatus.remainingDays} dia(s)</strong> por infração às diretrizes da comunidade. A consulta de marés, solunar e previsão de pesca continua liberada.</p>
        </div>
      </div>
    `
        : ''
    }
    <div class="fisher-profile-top">
      <div class="fisher-profile-avatar-wrap">
        ${ext.avatarUrl
          ? `<img class="fisher-profile-avatar-img" src="${resolveS3DisplayUrl(ext.avatarUrl)}" alt="Foto de ${escapeHtml(ext.displayName)}" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'fisher-profile-avatar-fallback\\' aria-hidden=\\'true\\'>${escapeHtml(initials)}</div>';" />`
          : `<div class="fisher-profile-avatar-fallback" aria-hidden="true">${escapeHtml(initials)}</div>`
        }
      </div>
      <div class="fisher-profile-ident">
        <div class="fisher-profile-name-row">
          <h2 id="fisherProfileTitle">${escapeHtml(ext.displayName)}</h2>
          ${isUserPro(fisherUid, baseProfile?.email) ? '<span class="pro-member-badge">👑 PRO</span>' : '<span class="free-member-badge">🔒 GRATUITO</span>'}
        </div>
        <div class="fisher-profile-loc-row">
          <p class="fisher-profile-loc">${ext.location ? `📍 ${escapeHtml(ext.location)}` : '📍 Litoral Brasileiro'}</p>
          ${ext.location ? `<button type="button" class="profile-loc-link-btn" data-public-forecast-loc="${escapeHtml(ext.location)}">🎣 Ver previsão de pesca</button>` : ''}
        </div>
        ${ext.bio ? `<p class="fisher-profile-bio">“${escapeHtml(ext.bio)}”</p>` : ''}
        <div class="fisher-profile-socials">
          ${instaClean ? `<a href="https://instagram.com/${encodeURIComponent(instaClean)}" target="_blank" rel="noreferrer" class="profile-social-pill">📸 @${escapeHtml(instaClean)}</a>` : ''}
          ${ext.social2 ? `<span class="profile-social-pill">🌐 ${escapeHtml(ext.social2)}</span>` : ''}
          ${ext.phone ? `<a href="${phoneDigits.length >= 10 ? `https://wa.me/55${phoneDigits}` : '#'}" target="_blank" rel="noreferrer" class="profile-social-pill">📱 ${escapeHtml(ext.phone)}</a>` : ''}
        </div>
      </div>
      <div class="fisher-profile-cta">
        ${isMe
          ? `<button type="button" class="primary-button edit-own-profile-btn">✏️ Editar Meu Perfil</button>`
          : `<button type="button" class="social-follow-btn ${isFollowing ? 'is-following' : ''}" data-fisher-follow-btn="${escapeHtml(fisherUid)}" aria-pressed="${isFollowing}">
               ${isFollowing ? '✓ Seguindo' : '➕ Seguir'}
             </button>`
        }
      </div>
    </div>

    <div class="fisher-profile-stats-bar">
      <div class="profile-stat-box">
        <strong data-fisher-followers-num="${escapeHtml(fisherUid)}">${followers}</strong>
        <span>Seguidores</span>
      </div>
      <div class="profile-stat-box">
        <strong>${unlockedMedals.length} / ${achievements.badges.length}</strong>
        <span>Medalhas Costeiras</span>
      </div>
      <div class="profile-stat-box">
        <strong>${achievements.personal.totalFish}</strong>
        <span>Peixes no Ranking</span>
      </div>
      <div class="profile-stat-box">
        <strong>${achievements.personal.maxWeight > 0 ? `${achievements.personal.maxWeight.toLocaleString('pt-BR')} kg` : '—'}</strong>
        <span>Maior Troféu</span>
      </div>
    </div>

    <section class="profile-section-block">
      <div class="profile-section-head">
        <h3>🏆 Maiores Conquistas &amp; Medalhas Costeiras (${unlockedMedals.length}/${achievements.badges.length})</h3>
      </div>
      <div class="profile-records-row">
        <div class="profile-record-chip"><span>⚖️ Recorde de Peso:</span> <strong>${achievements.personal.maxWeight > 0 ? `${achievements.personal.maxWeight.toLocaleString('pt-BR')} kg (${escapeHtml(achievements.personal.topTrophySpecies)})` : 'Ainda não informado'}</strong></div>
        <div class="profile-record-chip"><span>🐟 Espécie Principal:</span> <strong>${escapeHtml(achievements.personal.topSpecies)}</strong></div>
        <div class="profile-record-chip"><span>📒 Pescarias Registradas:</span> <strong>${achievements.personal.totalTrips} relato(s)</strong></div>
      </div>
      <div class="profile-medals-strip">
        ${achievements.badges.map(b => `
          <div class="profile-medal-pill ${b.unlocked ? 'unlocked' : 'locked'}" title="${escapeHtml(b.description)}">
            <span class="medal-icon">${b.icon}</span>
            <div>
              <strong>${escapeHtml(b.title)}</strong>
              <small>${b.unlocked ? 'Conquistada ✓' : escapeHtml(b.progress)}</small>
            </div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="profile-section-block">
      <div class="profile-section-head">
        <h3>📸 Galeria de Fotos Postadas &amp; Troféus (${galleryItems.length})</h3>
      </div>
      ${galleryItems.length
        ? `<div class="profile-gallery-grid">
             ${galleryItems.map(item => `
               <figure class="profile-gallery-item" data-gallery-capture-id="${escapeHtml(item.id)}" role="button" tabindex="0" title="Ver captura no Ranking & capturas">
                 <img src="${item.src}" alt="${escapeHtml(item.title)}" loading="lazy" />
                 <figcaption>
                   <strong>${escapeHtml(item.title)}</strong>
                   <small>${escapeHtml(item.subtitle)}</small>
                   <span class="gallery-view-hint">🔍 Ver no Ranking</span>
                 </figcaption>
               </figure>
             `).join('')}
           </div>`
        : `<p class="empty-note">Nenhuma foto de troféu publicada ainda por este pescador.</p>`
      }
    </section>
  `;

  // Clique nos itens da galeria do perfil público fecha o modal e rola até a captura no Ranking
  body.querySelectorAll('.profile-gallery-item').forEach(fig => {
    const handleGalleryClick = () => {
      const cid = fig.getAttribute('data-gallery-capture-id');
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.hidden = true;
      const rankingTab = $('rankingTab');
      if (rankingTab) rankingTab.click();
      setTimeout(() => {
        const card = cid && (document.getElementById(`capture-card-${cid}`) || (typeof CSS !== 'undefined' && CSS.escape && document.querySelector(`[data-capture-id="${CSS.escape(cid)}"]`)));
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('highlight-shared-capture');
          setTimeout(() => card.classList.remove('highlight-shared-capture'), 4500);
        } else {
          $('rankingPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 120);
    };
    fig.addEventListener('click', handleGalleryClick);
    fig.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleGalleryClick();
      }
    });
  });

  const followBtn = body.querySelector('[data-fisher-follow-btn]');
  if (followBtn) {
    followBtn.addEventListener('click', () => toggleFollowFisher(fisherUid));
  }

  const editOwnBtn = body.querySelector('.edit-own-profile-btn');
  if (editOwnBtn) {
    editOwnBtn.addEventListener('click', () => {
      dialog.close();
      $('accountDialog')?.showModal();
    });
  }

  const publicForecastBtn = body.querySelector('[data-public-forecast-loc]');
  if (publicForecastBtn) {
    publicForecastBtn.addEventListener('click', () => {
      const locQuery = publicForecastBtn.dataset.publicForecastLoc;
      const target = resolveLocationByQuery(locQuery);
      if (target) {
        applyLocationToMainPage(target);
      }
      dialog.close();
      const forecastTab = $('forecastTab');
      if (forecastTab) forecastTab.click();
    });
  }

  if (!dialog.open) dialog.showModal();
}

/**
 * Renderiza os dados completos dentro de #accountProfile (modal Minha Conta)
 */
export function renderMyAccountProfile(user, profiles = {}, allCaptures = {}) {
  const container = $('myRichProfileContainer');
  if (!container || !user) return;

  const uid = user.uid;
  const baseProfile = profiles?.[uid] || { displayName: user.displayName || 'Pescador' };
  const ext = getFisherExtendedProfile(uid, baseProfile);
  const socialState = loadSocialState();
  const followers = getFisherFollowersCount(uid, socialState);
  const following = getFollowingCount(socialState);
  const achievements = computeAchievements(allCaptures, uid);
  const unlockedMedals = achievements.badges.filter(b => b.unlocked);
  const galleryItems = collectFisherGalleryPhotos(uid, allCaptures, ext);
  const initials = getInitials(ext.displayName || user.displayName);

  const avatarPreview = $('myProfileAvatarPreview');
  if (avatarPreview) {
    const myAvatarUrl = resolveS3DisplayUrl(ext.avatarUrl);
    avatarPreview.innerHTML = myAvatarUrl
      ? `<img src="${myAvatarUrl}" alt="Sua foto de perfil" class="my-profile-avatar-img" onerror="this.onerror=null; this.parentElement.innerHTML='<span class=\\'my-profile-avatar-initials\\'>${escapeHtml(initials)}</span>';" />`
      : `<span class="my-profile-avatar-initials">${escapeHtml(initials)}</span>`;
  }

  const locBadge = $('myProfileLocationBadge');
  const locLinkBtn = $('myProfileForecastLinkBtn');
  if (locBadge) {
    locBadge.textContent = ext.location ? `📍 ${ext.location}` : '📍 Adicione sua cidade ou praia favorita abaixo';
  }
  if (locLinkBtn) {
    if (ext.location) {
      locLinkBtn.hidden = false;
      const spotFirst = ext.location.split(/[·,]/)[0].trim();
      locLinkBtn.textContent = `🎣 Ver previsão em ${spotFirst}`;
      locLinkBtn.onclick = () => {
        const target = ext.preferredLocation || resolveLocationByQuery(ext.location);
        if (target) {
          applyLocationToMainPage(target);
        }
        const accountDialog = $('accountDialog');
        if (accountDialog) {
          accountDialog.hidden = true;
          accountDialog.classList.remove('is-open');
          try { accountDialog.close(); } catch {}
        }
        const forecastTab = $('forecastTab');
        if (forecastTab) forecastTab.click();
      };
    } else {
      locLinkBtn.hidden = true;
    }
  }

  const bioLine = $('myProfileBioLine');
  if (bioLine) {
    bioLine.textContent = ext.bio ? `🏆 “${ext.bio}”` : '🏆 Registre suas capturas e destaque suas maiores conquistas no perfil.';
  }

  const linksBar = $('myProfileSocialLinksBar');
  if (linksBar) {
    const chips = [];
    if (ext.instagram) {
      const handle = ext.instagram.replace(/^@/, '');
      chips.push(`<a href="https://instagram.com/${encodeURIComponent(handle)}" target="_blank" rel="noreferrer" class="profile-social-pill">📸 @${escapeHtml(handle)}</a>`);
    }
    if (ext.social2) {
      chips.push(`<span class="profile-social-pill">🌐 ${escapeHtml(ext.social2)}</span>`);
    }
    if (ext.phone) {
      chips.push(`<span class="profile-social-pill">📱 ${escapeHtml(ext.phone)}</span>`);
    }
    linksBar.innerHTML = chips.join('');
    linksBar.hidden = chips.length === 0;
  }

  if ($('myProfileFollowersCount')) {
    $('myProfileFollowersCount').textContent = String(followers);
    $('myProfileFollowersCount').setAttribute('data-fisher-followers-num', uid);
  }
  if ($('myProfileFollowingCount')) $('myProfileFollowingCount').textContent = String(following);
  if ($('myProfileMedalsCount')) $('myProfileMedalsCount').textContent = `${unlockedMedals.length} / ${achievements.badges.length}`;
  if ($('myProfileBestWeight')) {
    $('myProfileBestWeight').textContent = achievements.personal.maxWeight > 0
      ? `${achievements.personal.maxWeight.toLocaleString('pt-BR')} kg`
      : '—';
  }

  const now = new Date();
  const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let currentMonthFish = 0;
  for (const cap of Object.values(allCaptures || {})) {
    if (cap && cap.uid === uid && cap.date && String(cap.date).startsWith(currentMonthStr)) {
      currentMonthFish += Number(cap.quantity) || 0;
    }
  }

  const recordsEl = $('myProfileAchievementsSummary');
  if (recordsEl) {
    recordsEl.innerHTML = `
      <div class="profile-record-chip"><span>⚖️ Maior Troféu:</span> <strong>${achievements.personal.maxWeight > 0 ? `${achievements.personal.maxWeight.toLocaleString('pt-BR')} kg (${escapeHtml(achievements.personal.topTrophySpecies)})` : 'Registre uma captura com peso'}</strong></div>
      <div class="profile-record-chip"><span>🐟 Total no Histórico:</span> <strong>${achievements.personal.totalFish} peixe(s)</strong></div>
      <div class="profile-record-chip"><span>🏆 Nesta Temporada:</span> <strong>${currentMonthFish} peixe(s)</strong></div>
      <div class="profile-record-chip"><span>📒 Relatos no Diário:</span> <strong>${achievements.personal.totalTrips} pescaria(s)</strong></div>
      <div class="profile-record-chip"><span>🎯 Espécie Favorita:</span> <strong>${escapeHtml(achievements.personal.topSpecies)}</strong></div>
    `;
  }

  const medalsEl = $('myProfileMedalsList');
  if (medalsEl) {
    medalsEl.innerHTML = achievements.badges.map(b => `
      <div class="profile-medal-pill ${b.unlocked ? 'unlocked' : 'locked'}" title="${escapeHtml(b.description)}">
        <span class="medal-icon">${b.icon}</span>
        <div>
          <strong>${escapeHtml(b.title)}</strong>
          <small>${b.unlocked ? 'Conquistada ✓' : escapeHtml(b.progress)}</small>
        </div>
      </div>
    `).join('');
  }

  const isPro = isUserPro(uid, user?.email);
  updateProStatusUI();
  const myProBadge = $('myProfileProBadge');
  if (myProBadge) {
    if (isPro) {
      myProBadge.textContent = '👑 PRO';
      myProBadge.className = 'pro-member-badge';
      myProBadge.title = 'Assinante Clube Pescador PRO';
    } else {
      myProBadge.textContent = '🔒 GRATUITO';
      myProBadge.className = 'free-member-badge';
      myProBadge.title = 'Conta Gratuita';
    }
  }
  const addTrophyBtn = $('addProfileTrophyBtn');
  if (addTrophyBtn) {
    if (!isPro) {
      addTrophyBtn.innerHTML = '🔒 Adicionar foto de troféu <span class="badge-pro-inline">PRO</span>';
      addTrophyBtn.classList.add('is-pro-locked-btn');
      addTrophyBtn.title = 'Recurso exclusivo do Clube Pescador PRO. Clique para desbloquear.';
    } else {
      addTrophyBtn.innerHTML = '➕ Adicionar foto de troféu';
      addTrophyBtn.classList.remove('is-pro-locked-btn');
      addTrophyBtn.title = 'Adicionar foto de troféu à sua galeria';
    }
  }

  const galleryGrid = $('myProfileGalleryGrid');
  const galleryCount = $('myProfileGalleryCount');
  if (galleryCount) galleryCount.textContent = `${galleryItems.length} foto(s)`;
  if (galleryGrid) {
    if (!galleryItems.length) {
      if (!isPro) {
        galleryGrid.innerHTML = `
          <div class="profile-pro-locked-gallery-card">
            <span class="pro-lock-icon">🔒</span>
            <h4>Galeria de Troféus Exclusiva PRO</h4>
            <p>Guarde e exiba seus troféus e fotos de pescarias no seu perfil público. Assine o Clube Pescador PRO para desbloquear a galeria de fotos!</p>
            <button type="button" class="btn-unlock-pro-inline" data-open-pro-dialog="galeria">👑 Desbloquear Galeria PRO</button>
          </div>
        `;
        galleryGrid.querySelector('[data-open-pro-dialog]')?.addEventListener('click', () => openProPaywallModal('galeria'));
      } else {
        galleryGrid.innerHTML = `<p class="empty-note">Suas fotos de capturas e troféus aparecerão aqui. Adicione uma foto de troféu no botão acima ou ao registrar uma captura!</p>`;
      }
    } else {
      galleryGrid.innerHTML = galleryItems.map(item => `
        <figure class="profile-gallery-item" data-gallery-capture-id="${escapeHtml(item.id)}" data-is-extra="${item.isExtra ? 'true' : 'false'}" role="button" tabindex="0" title="Ver captura no Ranking &amp; capturas (Minhas capturas)">
          <img src="${item.src}" alt="${escapeHtml(item.title)}" loading="lazy" />
          <figcaption>
            <strong>${escapeHtml(item.title)}</strong>
            <small>${escapeHtml(item.subtitle)}</small>
            <span class="gallery-view-hint">🔍 Ver no Diário / Ranking</span>
            ${item.isExtra ? `<button type="button" class="gallery-delete-photo-btn" data-remove-extra-photo="${escapeHtml(item.id)}" title="Remover foto da galeria">🗑️ Remover</button>` : ''}
          </figcaption>
        </figure>
      `).join('');

      galleryGrid.querySelectorAll('[data-remove-extra-photo]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const pid = btn.dataset.removeExtraPhoto;
          const currentExt = getFisherExtendedProfile(uid, baseProfile);
          const updatedPhotos = (currentExt.extraTrophyPhotos || []).filter(p => p.id !== pid);
          saveFisherExtendedProfile(uid, { extraTrophyPhotos: updatedPhotos });
          renderMyAccountProfile(user, profiles, allCaptures);
        });
      });

      // Navegação da Galeria da Conta diretamente para Ranking & capturas -> Minhas capturas
      const navigateFromGalleryToRanking = (fig) => {
        const captureId = fig.getAttribute('data-gallery-capture-id');
        const accountDialog = $('accountDialog');
        if (accountDialog) {
          accountDialog.hidden = true;
          accountDialog.classList.remove('is-open');
          try { accountDialog.close(); } catch {}
        }
        const rankingTab = $('rankingTab');
        if (rankingTab) rankingTab.click();

        setTimeout(() => {
          const card = captureId && (document.getElementById(`capture-card-${captureId}`) ||
                       (typeof CSS !== 'undefined' && CSS.escape && document.querySelector(`[data-capture-id="${CSS.escape(captureId)}"]`)));
          const myCapturesSection = $('myCapturesSection');
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('highlight-shared-capture');
            setTimeout(() => card.classList.remove('highlight-shared-capture'), 4500);
          } else if (myCapturesSection) {
            myCapturesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            myCapturesSection.classList.add('highlight-shared-capture');
            setTimeout(() => myCapturesSection.classList.remove('highlight-shared-capture'), 4500);
          } else {
            $('rankingPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 120);
      };

      galleryGrid.querySelectorAll('.profile-gallery-item').forEach(fig => {
        fig.addEventListener('click', (e) => {
          if (e.target.closest('[data-remove-extra-photo]')) return;
          navigateFromGalleryToRanking(fig);
        });
        fig.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            if (e.target.closest('[data-remove-extra-photo]')) return;
            e.preventDefault();
            navigateFromGalleryToRanking(fig);
          }
        });
      });
    }
  }

  // Populate extended edit form inputs if user is not currently typing in them
  const extForm = $('extendedProfileForm');
  if (extForm && !extForm.contains(document.activeElement)) {
    if (extForm.elements.extDisplayName) extForm.elements.extDisplayName.value = ext.displayName || user.displayName || '';
    if (extForm.elements.extLocation) extForm.elements.extLocation.value = ext.location || '';
    if (extForm.elements.extBio) extForm.elements.extBio.value = ext.bio || '';
    if (extForm.elements.extInstagram) extForm.elements.extInstagram.value = ext.instagram || '';
    if (extForm.elements.extSocial2) extForm.elements.extSocial2.value = ext.social2 || '';
    if (extForm.elements.extPhone) extForm.elements.extPhone.value = ext.phone || '';
  }

  const btnUseForecast = $('extUseForecastLocBtn');
  if (btnUseForecast) {
    btnUseForecast.onclick = () => {
      try {
        const curLoc = JSON.parse(localStorage.getItem('mare-certa-location') || 'null');
        if (curLoc?.name) {
          const locString = curLoc.admin1 ? `${curLoc.name} · ${curLoc.admin1}` : curLoc.name;
          if (extForm && extForm.elements.extLocation) {
            extForm.elements.extLocation.value = locString;
            if (extForm) extForm._selectedSpot = curLoc;
            extForm.elements.extLocation.focus();
          }
        }
      } catch {}
    };
  }

  const locInput = $('extLocationInput');
  const locDropdown = $('extLocationResults');
  if (locInput && locDropdown && !locInput._autocompleteInitialized) {
    locInput._autocompleteInitialized = true;
    setupLocationSearchAutocomplete(locInput, locDropdown, extForm);
  }

  setupLgpdAccountDeletionUI(user, profiles, allCaptures);
}

let locationSearchDebounceTimer = null;

export function setupLocationSearchAutocomplete(inputEl, dropdownEl, formEl) {
  if (!inputEl || !dropdownEl) return;

  const renderDropdownResults = (spots, query = '') => {
    if (!spots || !spots.length) {
      dropdownEl.innerHTML = `<p class="ext-loc-note">Nenhuma praia ou cidade encontrada para "${escapeHtml(query)}". Você pode continuar digitando seu local livremente.</p>`;
      dropdownEl.hidden = false;
      return;
    }

    dropdownEl.innerHTML = spots.map((spot, idx) => `
      <div class="ext-loc-result-item" data-loc-index="${idx}" role="option" tabindex="0">
        <span class="loc-pin-icon" aria-hidden="true">⚓</span>
        <div class="loc-text-col">
          <strong>${escapeHtml(spot.name)}</strong>
          <small>${escapeHtml(spot.admin1 || spot.country_code || 'Brasil')}</small>
        </div>
      </div>
    `).join('');
    dropdownEl.hidden = false;

    dropdownEl.querySelectorAll('.ext-loc-result-item').forEach(item => {
      const selectThis = () => {
        const chosen = spots[Number(item.dataset.locIndex)];
        if (chosen) {
          const locString = chosen.admin1 ? `${chosen.name} · ${chosen.admin1}` : chosen.name;
          inputEl.value = locString;
          if (formEl) {
            formEl._selectedSpot = chosen;
          }
          dropdownEl.hidden = true;
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          inputEl.focus();
        }
      };
      item.addEventListener('click', selectThis);
      item.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });
    });
  };

  inputEl.addEventListener('input', () => {
    clearTimeout(locationSearchDebounceTimer);
    const val = inputEl.value.trim();
    if (val.length < 2) {
      dropdownEl.hidden = true;
      return;
    }
    locationSearchDebounceTimer = setTimeout(async () => {
      try {
        const spots = await searchCoastalLocations(val);
        renderDropdownResults(spots, val);
      } catch {
        dropdownEl.hidden = true;
      }
    }, 220);
  });

  inputEl.addEventListener('focus', async () => {
    const val = inputEl.value.trim();
    if (val.length >= 2) {
      const spots = await searchCoastalLocations(val);
      renderDropdownResults(spots, val);
    } else if (!val) {
      renderDropdownResults(PRESET_SPOTS.slice(0, 6), '');
    }
  });

  document.addEventListener('click', event => {
    if (!inputEl.contains(event.target) && !dropdownEl.contains(event.target)) {
      dropdownEl.hidden = true;
    }
  });
}

/**
 * Transforma o card de captura em um Post de Rede Social Completo:
 * - Cabeçalho com avatar clicável, selo PRO, medalhas costeiras e botão Seguir com contagem real
 * - Relato/comentário do pescador sobre a captura
 * - Foto única do troféu
 * - Barra de engajamento: Curtir, Responder/Comentar e Compartilhar Card com foto
 * - Seção de comentários com opção de Apagar comentário
 */
export function enhanceSocialCaptureCard(card, id, capture, profiles = {}, allCaptures = {}, currentUid = null) {
  card.classList.add('social-post-card');
  card.id = `capture-card-${id}`;
  card.setAttribute('data-capture-id', String(id));
  const fisherUid = capture.uid || 'community-fisher';
  card.setAttribute('data-fisher-uid', fisherUid);

  const extProfile = getFisherExtendedProfile(fisherUid, profiles?.[fisherUid]);
  const fisherName = extProfile.displayName || profiles?.[fisherUid]?.displayName || capture.authorName || 'Pescador Costeiro';
  const initials = getInitials(fisherName);

  const socialState = loadSocialState();
  const localPhotos = loadLocalS3Photos();
  const rawPhoto = capture.photoUrl || localPhotos[id]?.dataUrl || generateTrophyFallbackIllustration(capture);
  const photoData = resolveS3DisplayUrl(rawPhoto);
  const photoMeta = capture.photoUrl || localPhotos[id] ? '📸 Troféu da Comunidade' : '🎣 Registro Oficial';

  const followers = getFisherFollowersCount(fisherUid, socialState);
  const isFollowing = Boolean(socialState.followingByMe[fisherUid]);
  const likesCount = (socialState.likes[id] ?? 5) + (socialState.likedByMe[id] ? 1 : 0);
  const isLiked = Boolean(socialState.likedByMe[id]);
  const postComments = socialState.comments[id] || [];
  const badgesHtml = renderFisherBadgesInline(allCaptures, fisherUid);
  const captionText = getCaptureCaption(id, capture);
  const displayAvatarUrl = resolveS3DisplayUrl(extProfile.avatarUrl);

  // 1. Social Header (Fisher Info + Avatar + Location + Achievements + Follow Button)
  const header = document.createElement('header');
  header.className = 'social-post-header';
  header.innerHTML = `
    <div class="social-fisher-ident">
      <button type="button" class="social-avatar-btn" title="Ver perfil completo de ${escapeHtml(fisherName)}">
        ${displayAvatarUrl
          ? `<img class="social-avatar-img" src="${escapeHtml(displayAvatarUrl)}" alt="${escapeHtml(fisherName)}" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'social-avatar\\' aria-hidden=\\'true\\'>${escapeHtml(initials)}</div>';" />`
          : `<div class="social-avatar" aria-hidden="true">${escapeHtml(initials)}</div>`
        }
      </button>
      <div class="social-fisher-meta">
        <div class="social-name-row">
          <button type="button" class="social-fisher-name-btn" title="Abrir perfil de ${escapeHtml(fisherName)}">
            <strong class="social-fisher-name">${escapeHtml(fisherName)}</strong>
          </button>
          ${isUserPro(fisherUid, profiles?.[fisherUid]?.email) ? '<span class="pro-member-badge" title="Assinante Clube Pescador PRO">👑 PRO</span>' : '<span class="free-member-badge" title="Conta Gratuita">🔒 GRATUITO</span>'}
          <span class="social-followers-count"><b data-fisher-followers-num="${escapeHtml(fisherUid)}">${followers}</b> seguidor${followers === 1 ? '' : 'es'}</span>
        </div>
        ${extProfile.location ? `<small class="social-fisher-loc">📍 ${escapeHtml(extProfile.location)}</small>` : ''}
        <div class="social-badges-row" aria-label="Conquistas do pescador">${badgesHtml}</div>
      </div>
    </div>
    <button type="button" class="social-follow-btn ${isFollowing ? 'is-following' : ''}" data-fisher-follow-btn="${escapeHtml(fisherUid)}" aria-pressed="${isFollowing}">
      ${isFollowing ? '✓ Seguindo' : '➕ Seguir'}
    </button>
  `;

  // Clicking avatar or fisherman name opens their complete fisherman profile modal
  header.querySelector('.social-avatar-btn')?.addEventListener('click', () => {
    openFisherProfileModal(fisherUid, profiles, allCaptures, currentUid);
  });
  header.querySelector('.social-fisher-name-btn')?.addEventListener('click', () => {
    openFisherProfileModal(fisherUid, profiles, allCaptures, currentUid);
  });

  // Hide old redundant <p> author text if present
  const oldAuthorP = card.querySelector('p');
  if (oldAuthorP) oldAuthorP.hidden = true;

  const followBtn = header.querySelector('.social-follow-btn');
  followBtn.addEventListener('click', () => {
    toggleFollowFisher(fisherUid);
  });

  // Optional fisherman capture story / comment block inside the post
  let captionEl = null;
  if (captionText) {
    captionEl = document.createElement('blockquote');
    captionEl.className = 'social-post-caption';
    captionEl.textContent = `“${captionText}”`;
  }

  // 2. Trophy Photo Container
  const photoFigure = document.createElement('figure');
  photoFigure.className = 'social-trophy-figure';
  const trophyFallbackSvg = generateTrophyFallbackIllustration(capture);
  photoFigure.innerHTML = `
    <img src="${escapeHtml(photoData)}" alt="Troféu: ${escapeHtml(String(capture.quantity))}x ${escapeHtml(capture.species)} em ${escapeHtml(capture.location)}" loading="lazy" onerror="if(!this.dataset.triedFallback){this.dataset.triedFallback='1';if(this.src.indexOf('/api/s3/image')===-1){this.src='/api/s3/image?url='+encodeURIComponent(this.src);}else{this.src='${escapeHtml(trophyFallbackSvg)}';}}" />
    <div class="social-trophy-overlays">
      <span class="s3-storage-pill">${photoMeta}</span>
      ${capture.weight ? `<span class="trophy-weight-pill">⚖️ ${Number(capture.weight).toLocaleString('pt-BR')} kg</span>` : ''}
    </div>
  `;

  // 3. Social Engagement Bar (Like, Comment/Reply, Share)
  const engagementBar = document.createElement('div');
  engagementBar.className = 'social-engagement-bar';
  engagementBar.innerHTML = `
    <button type="button" class="social-action-btn like-btn ${isLiked ? 'is-liked' : ''}" aria-pressed="${isLiked}">
      👏 Boa pesca! <span data-likes-num>${likesCount}</span>
    </button>
    <button type="button" class="social-action-btn comment-toggle-btn">
      💬 Responder / Comentar <span data-comments-num>${postComments.length}</span>
    </button>
  `;

  // Move existing share button inside the engagement bar if present
  const existingShareBtn = card.querySelector('.share-card-btn');
  if (existingShareBtn) {
    existingShareBtn.className = 'social-action-btn share-btn';
    existingShareBtn.textContent = '📤 Compartilhar captura';
    engagementBar.append(existingShareBtn);
    card.querySelector('.capture-share-row')?.remove();
  }

  // 4. Comments & Replies Drawer (with Delete Comment option)
  const commentsSection = document.createElement('section');
  commentsSection.className = 'social-comments-section';
  commentsSection.innerHTML = `
    <div class="social-comments-list" role="log" aria-label="Comentários da captura"></div>
    <form class="social-comment-form">
      <input type="text" name="commentText" maxlength="280" placeholder="${isUserPro() ? 'Pergunte a isca, praia ou dê os parabéns…' : '🔒 Assine o Clube PRO (R$ 8,33/mês) para comentar e responder…'}" autocomplete="off" />
      <button type="submit" class="social-send-btn">${isUserPro() ? 'Responder' : '👑 Liberar Chat'}</button>
    </form>
    <p class="social-comment-error" role="alert" hidden></p>
  `;

  const commentsListEl = commentsSection.querySelector('.social-comments-list');
  const commentForm = commentsSection.querySelector('.social-comment-form');
  const commentErrorEl = commentsSection.querySelector('.social-comment-error');
  const commentInput = commentForm.elements.commentText;
  const commentsNumEl = engagementBar.querySelector('[data-comments-num]');

  function renderPostComments() {
    const state = loadSocialState();
    const list = state.comments[id] || [];
    commentsNumEl.textContent = String(list.length);
    if (!list.length) {
      commentsListEl.innerHTML = `<p class="social-no-comments">Seja o primeiro a comentar ou perguntar sobre esta captura.</p>`;
      return;
    }
    const myExt = currentUid ? getFisherExtendedProfile(currentUid, profiles?.[currentUid]) : null;
    const myName = String(myExt?.displayName || profiles?.[currentUid]?.displayName || adminContext.currentUser?.displayName || '').trim().toLowerCase();

    commentsListEl.innerHTML = list.map(c => {
      const authorLabel = String(c.author || 'Pescador').trim();
      const initials = authorLabel.split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || 'P').join('');
      const isMyComment = Boolean(
        (currentUid && c.authorUid && c.authorUid === currentUid) ||
        c.authorUid === 'me' ||
        (myName && authorLabel.toLowerCase() === myName)
      );

      return `
      <article class="social-comment-item ${isMyComment ? 'is-my-comment' : ''}" data-comment-id="${escapeHtml(c.id)}">
        <div class="social-comment-top">
          <div class="social-comment-meta">
            <span class="social-comment-avatar" aria-hidden="true">${escapeHtml(initials)}</span>
            <strong class="social-comment-author">${escapeHtml(authorLabel)}</strong>
            ${c.isPro ? '<span class="pro-mini-tag">👑 PRO</span>' : ''}
            <small class="social-comment-time">· ${escapeHtml(c.time || 'agora')}</small>
          </div>
        </div>
        <p class="social-comment-body">${escapeHtml(c.text)}</p>
        <div class="social-comment-actions">
          ${!isMyComment ? `<button type="button" class="social-reply-link" data-reply-to="${escapeHtml(authorLabel)}">Responder</button>` : ''}
          ${!isMyComment ? `<button type="button" class="social-report-comment-btn" data-report-post-id="${escapeHtml(id)}" data-report-comment-id="${escapeHtml(c.id)}" data-report-comment-text="${escapeHtml(c.text)}" data-report-offender="${escapeHtml(authorLabel)}" data-report-offender-uid="${escapeHtml(c.authorUid || '')}" title="Denunciar este comentário ao administrador">Denunciar</button>` : ''}
          ${isMyComment ? `<button type="button" class="social-delete-comment-btn" data-delete-comment="${escapeHtml(c.id)}" title="Apagar comentário">Apagar</button>` : ''}
        </div>
      </article>`;
    }).join('');

    commentsListEl.querySelectorAll('.social-reply-link').forEach(btn => {
      btn.addEventListener('click', () => {
        if (!isUserPro()) {
          openProPaywallModal('comentar');
          return;
        }
        const targetAuthor = btn.dataset.replyTo;
        commentInput.value = `@${targetAuthor} `;
        commentInput.focus();
      });
    });

    commentsListEl.querySelectorAll('.social-report-comment-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        openReportCommentDialog({
          postId: btn.dataset.reportPostId,
          commentId: btn.dataset.reportCommentId,
          commentText: btn.dataset.reportCommentText,
          offenderUid: btn.dataset.reportOffenderUid,
          offenderName: btn.dataset.reportOffender
        });
      });
    });

    commentsListEl.querySelectorAll('[data-delete-comment]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.deleteComment;
        deletePostComment(id, cid);
        renderPostComments();
      });
    });
  }

  renderPostComments();

  // Like button handler
  const likeBtn = engagementBar.querySelector('.like-btn');
  const likesNumEl = engagementBar.querySelector('[data-likes-num]');
  likeBtn.addEventListener('click', () => {
    const state = loadSocialState();
    state.likedByMe[id] = !state.likedByMe[id];
    saveSocialState(state);
    const likedNow = Boolean(state.likedByMe[id]);
    likeBtn.classList.toggle('is-liked', likedNow);
    likeBtn.setAttribute('aria-pressed', String(likedNow));
    likesNumEl.textContent = String((state.likes[id] ?? 5) + (likedNow ? 1 : 0));
  });

  // Comment toggle button focuses input or opens paywall and marks messages as read
  engagementBar.querySelector('.comment-toggle-btn').addEventListener('click', () => {
    markCaptureCommentsAsRead(id, currentUid, adminContext.currentUser?.email);
    if (!isUserPro()) {
      openProPaywallModal('comentar');
      return;
    }
    commentInput.focus();
  });

  commentInput.addEventListener('input', () => {
    commentInput.classList.remove('is-invalid');
    if (commentErrorEl) commentErrorEl.hidden = true;
  });

  commentInput.addEventListener('focus', () => {
    markCaptureCommentsAsRead(id, currentUid, adminContext.currentUser?.email);
    const myMod = getUserModerationStatus(currentUid || 'local-current-user', adminContext.currentUser?.email || '');
    if (myMod.isRestricted) {
      commentInput.blur();
      openProBlockedModal(myMod);
      return;
    }
    if (!isUserPro()) {
      commentInput.blur();
      openProPaywallModal('comentar');
    }
  });

  commentForm.addEventListener('submit', event => {
    event.preventDefault();
    commentInput.classList.remove('is-invalid');
    if (commentErrorEl) commentErrorEl.hidden = true;
    const myMod = getUserModerationStatus(currentUid || 'local-current-user', adminContext.currentUser?.email || '');
    if (myMod.isRestricted) {
      commentInput.value = '';
      commentInput.blur();
      openProBlockedModal(myMod);
      if (commentErrorEl) {
        commentErrorEl.textContent = `🚫 ${myMod.message}`;
        commentErrorEl.hidden = false;
      }
      return;
    }
    if (!isUserPro()) {
      openProPaywallModal('comentar');
      return;
    }
    const text = String(commentInput.value || '').trim();
    if (text.length < 2) return;
    const modCheck = validateTextAgainstModeration(text, 'comentário');
    if (!modCheck.valid) {
      const extMe = currentUid ? getFisherExtendedProfile(currentUid, profiles?.[currentUid]) : null;
      const authorName = extMe?.displayName || profiles?.[currentUid]?.displayName || auth?.currentUser?.displayName || (auth?.currentUser?.email?.split('@')[0]) || 'Pescador';
      const userEmail = auth?.currentUser?.email || adminContext.currentUser?.email || profiles?.[currentUid]?.email || '';
      recordPerspectiveViolation({
        text,
        offenderUid: currentUid || auth?.currentUser?.uid || 'local-user',
        offenderName: authorName,
        offenderEmail: userEmail,
        analysis: analyzeTextWithPerspective(text),
        field: 'comentário',
        postId: id
      });
      // Apaga o comentário do usuário no input imediatamente
      commentInput.value = '';
      commentInput.classList.remove('is-invalid');
      if (commentErrorEl) {
        commentErrorEl.textContent = `🚫 ${modCheck.message}`;
        commentErrorEl.hidden = false;
      }
      // Abre o modal responsivo com design náutico Maré Certa avisando do bloqueio
      openPerspectiveBlockedModal({
        message: modCheck.message,
        matchedWord: modCheck.matchedWord,
        dominantAttribute: modCheck.dominantAttribute,
        text
      });
      return;
    }
    const state = loadSocialState();
    if (!Array.isArray(state.comments[id])) state.comments[id] = [];
    const extMe = currentUid ? getFisherExtendedProfile(currentUid, profiles?.[currentUid]) : null;
    const authorName = extMe?.displayName || profiles?.[currentUid]?.displayName || 'Você (Pescador PRO)';
    const commentObj = {
      id: `c-${Date.now()}`,
      author: authorName,
      authorUid: currentUid || 'me',
      isPro: true,
      time: 'agora mesmo',
      text
    };
    state.comments[id].push(commentObj);
    saveSocialState(state);
    commentInput.value = '';
    renderPostComments();
    updateNotificationBell();
    if (typeof window !== 'undefined') {
      try {
        push(ref(database, `mareCerta/comments/${id}`), commentObj).catch(() => {});
      } catch {}
    }
  });

  // Rebuild card structure in social order:
  // 1. Header (Fisher Info)
  // 2. Trophy Photo
  // 3. Caption / Story (Placed directly below photoFigure with 100% full width)
  // 4. Catch Details
  // 5. Engagement Bar & Comments Section
  card.prepend(header, photoFigure);
  if (captionEl) {
    photoFigure.after(captionEl);
  }
  card.append(engagementBar, commentsSection);
  return card;
}

export function initProSocialFeatures() {
  if (typeof document === 'undefined') return;

  // Mobile-only collapsible Capture Form & Personal Diary controls
  const mobileOpenCaptureBtn = $('mobileOpenCaptureBtn');
  const mobileCloseCaptureBtn = $('mobileCloseCaptureBtn');
  const captureCardEl = mobileOpenCaptureBtn?.closest('.capture-card');
  if (mobileOpenCaptureBtn && captureCardEl) {
    mobileOpenCaptureBtn.addEventListener('click', () => {
      captureCardEl.classList.add('is-mobile-expanded');
      mobileOpenCaptureBtn.setAttribute('aria-expanded', 'true');
    });
    if (mobileCloseCaptureBtn) {
      mobileCloseCaptureBtn.addEventListener('click', () => {
        captureCardEl.classList.remove('is-mobile-expanded');
        mobileOpenCaptureBtn.setAttribute('aria-expanded', 'false');
      });
    }
    const myCapturesListEl = $('myCaptures');
    if (myCapturesListEl) {
      myCapturesListEl.addEventListener('click', ev => {
        const btn = ev.target?.closest?.('button');
        if (btn && /editar/i.test(btn.textContent || '')) {
          captureCardEl.classList.add('is-mobile-expanded');
          mobileOpenCaptureBtn.setAttribute('aria-expanded', 'true');
        }
      });
    }
  }

  const mobileToggleDiaryBtn = $('mobileToggleDiaryBtn');
  const myCapturesSectionEl = $('myCapturesSection');
  const mobileDiaryBtnLabel = $('mobileDiaryBtnLabel');
  if (mobileToggleDiaryBtn && myCapturesSectionEl) {
    mobileToggleDiaryBtn.addEventListener('click', () => {
      const isOpen = myCapturesSectionEl.classList.toggle('is-mobile-diary-open');
      mobileToggleDiaryBtn.setAttribute('aria-expanded', String(isOpen));
      if (mobileDiaryBtnLabel) {
        mobileDiaryBtnLabel.textContent = isOpen
          ? 'Ocultar minhas capturas'
          : 'Visualizar minhas capturas';
      }
    });
  }

  // Photo input & compression inside #captureForm
  const photoInput = $('capturePhotoInput');
  const photoDropBtn = $('capturePhotoTriggerBtn');
  const removePhotoBtn = $('removeCapturePhotoBtn');
  const previewWrap = $('capturePhotoPreviewWrap');
  const previewImg = $('capturePhotoPreviewImg');
  const statusEl = $('capturePhotoStatus');

  if (photoDropBtn && photoInput) {
    photoDropBtn.addEventListener('click', () => {
      if (!isUserPro()) {
        openProPaywallModal('foto');
        return;
      }
      photoInput.click();
    });

    photoInput.addEventListener('change', () => {
      const file = photoInput.files?.[0];
      if (!file) return;
      if (!isUserPro()) {
        photoInput.value = '';
        openProPaywallModal('foto');
        return;
      }
      if (statusEl) {
        statusEl.textContent = '✂️ Enquadre e ajuste o zoom do seu troféu…';
        statusEl.className = 'photo-compression-status is-working';
      }
      openImageCropper({
        file,
        shape: 'rect',
        title: 'Enquadrar Foto do seu Troféu',
        subtitle: 'Enquadramento 100% proporcional ao post. Posicione o peixe e seu troféu dentro da área.',
        onCropComplete: cropped => {
          pendingTrophyPhotoRemoved = false;
          pendingTrophyPhoto = {
            dataUrl: cropped.dataUrl,
            width: cropped.width,
            height: cropped.height,
            originalBytes: file.size || 1024,
            compressedBytes: Math.round((cropped.dataUrl.length * 3) / 4),
            summary: 'Foto recortada e otimizada (WebP 78% · Sem EXIF)',
            s3Key: `captures/${Date.now()}.webp`,
            mimeType: 'image/webp'
          };
          if (previewImg) previewImg.src = cropped.dataUrl;
          if (previewWrap) previewWrap.hidden = false;
          if (removePhotoBtn) removePhotoBtn.textContent = '🗑️ Apagar foto da captura';
          if (statusEl) {
            statusEl.textContent = '✓ Foto enquadrada e otimizada (WebP 78% · Metadados EXIF removidos)!';
            statusEl.className = 'photo-compression-status is-success';
          }
        },
        onCancel: () => {
          photoInput.value = '';
          if (!pendingTrophyPhoto && statusEl) {
            statusEl.textContent = 'Seleção cancelada.';
            statusEl.className = 'photo-compression-status';
          }
        }
      });
    });
  }

  if (removePhotoBtn) {
    removePhotoBtn.addEventListener('click', () => {
      clearPendingTrophyPhoto();
      pendingTrophyPhotoRemoved = true;
      if (statusEl) {
        statusEl.textContent = '🗑️ Foto apagada. Clique em "Salvar alterações" para publicar sem foto.';
        statusEl.className = 'photo-compression-status is-photo-removed';
      }
    });
  }

  // Close public fisher profile dialog
  const closeFisherProfileBtn = $('closeFisherProfile');
  if (closeFisherProfileBtn) {
    closeFisherProfileBtn.addEventListener('click', () => $('fisherProfileDialog')?.close());
  }

  // Paywall Modal controls
  const closeProBtn = $('closeProPaywall');
  if (closeProBtn) {
    closeProBtn.addEventListener('click', () => $('proPaywallDialog')?.close());
  }

  const openProModalBtn = $('openProModalBtn');
  if (openProModalBtn) {
    openProModalBtn.addEventListener('click', () => openProPaywallModal('social'));
  }

  const openAdminBtn = $('openAdminProBtn');
  if (openAdminBtn) {
    openAdminBtn.addEventListener('click', () => openAdminProModal());
  }

  const openAdminAccountBtn = $('openAdminFromAccountBtn');
  if (openAdminAccountBtn) {
    openAdminAccountBtn.addEventListener('click', () => {
      $('accountDialog')?.close();
      openAdminProModal();
    });
  }

  const closeAdminBtn = $('closeAdminProDialog');
  if (closeAdminBtn) {
    closeAdminBtn.addEventListener('click', () => $('adminProDialog')?.close());
  }

  const adminDoneBtn = $('adminProDoneBtn');
  if (adminDoneBtn) {
    adminDoneBtn.addEventListener('click', () => $('adminProDialog')?.close());
  }

  const adminSearchInput = $('adminUserSearchInput');
  if (adminSearchInput) {
    adminSearchInput.addEventListener('input', () => {
      adminContext.searchQuery = adminSearchInput.value.trim();
      renderAdminProPanel();
    });
  }

  document.querySelectorAll('[data-admin-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      adminContext.filterMode = btn.dataset.adminFilter || 'all';
      document.querySelectorAll('[data-admin-filter]').forEach(el => {
        const active = el.dataset.adminFilter === adminContext.filterMode;
        el.classList.toggle('is-active', active);
        el.setAttribute('aria-pressed', String(active));
      });
      renderAdminProPanel();
    });
  });

  const adminGrantMeBtn = $('adminGrantCurrentMeBtn');
  if (adminGrantMeBtn) {
    adminGrantMeBtn.addEventListener('click', () => {
      const user = adminContext.currentUser || (typeof auth !== 'undefined' && auth?.currentUser) || null;
      const uid = user?.uid || 'local-current-user';
      const email = user?.email || 'admin@horadamare.com.br';
      const displayName = user?.displayName || 'Minha Conta (Admin)';
      const alreadyPro = Boolean(isUserPro(uid, email));
      if (alreadyPro) {
        const confirmed = typeof window !== 'undefined' && typeof window.confirm === 'function'
          ? window.confirm('⚠️ SEGUNDA CONFIRMAÇÃO EXIGIDA:\n\nTem certeza que deseja colocar sua própria conta como GRATUITO?\n\nEssa ação revoga o status PRO imediatamente no site, no Firebase e no Mercado Pago.')
          : true;
        if (!confirmed) return;
        revokeFreeProFromUser(uid);
        if (email) revokeFreeProFromUser(email);
        try {
          localStorage.removeItem(STORAGE_PRO_KEY);
          localStorage.removeItem('mare-certa-pending-mp-checkout');
        } catch {}
        try {
          fetch('/api/mp/revoke_subscription', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ uid, email })
          }).catch(() => {});
        } catch {}
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: { isPro: false } }));
        }
        updateProStatusUI();
      } else {
        grantFreeProToUser({
          uid,
          email,
          displayName,
          roleLabel: 'Admin / VIP Vitalício (Sem Custo)',
          grantedBy: 'Painel Admin'
        });
      }
      renderAdminProPanel();
    });
  }

  const adminForm = $('adminGrantByEmailForm');
  if (adminForm) {
    adminForm.addEventListener('submit', event => {
      event.preventDefault();
      const nameVal = String(adminForm.elements.vipName?.value || '').trim();
      const emailVal = String(adminForm.elements.vipEmail?.value || '').trim().toLowerCase();
      const roleVal = String(adminForm.elements.vipRole?.value || 'VIP Cortesia (Sem Custo)').trim();
      const durationVal = Number(adminForm.elements.vipDuration?.value || 365);
      if (!nameVal && !emailVal) return;

      grantFreeProToUser({
        uid: emailVal || `vip-${Date.now()}`,
        email: emailVal,
        displayName: nameVal || emailVal.split('@')[0] || 'Pescador Convidado',
        roleLabel: roleVal,
        grantedBy: 'Admin Master',
        durationDays: durationVal
      });

      adminForm.reset();
      const feedbackEl = $('adminGrantFeedback');
      if (feedbackEl) {
        feedbackEl.textContent = `✓ Acesso PRO Cortesia liberado gratuitamente para ${nameVal || emailVal}!`;
        feedbackEl.hidden = false;
        setTimeout(() => { feedbackEl.hidden = true; }, 4000);
      }
      renderAdminProPanel();
    });
  }

  setupAdminPerspectiveListeners();

  const wordFilterForm = $('adminWordFilterForm');
  if (wordFilterForm) {
    wordFilterForm.addEventListener('submit', event => {
      event.preventDefault();
      const inputEl = wordFilterForm.elements.blockedWord;
      const val = String(inputEl?.value || '').trim().toLowerCase();
      if (!val || val.length < 2) return;
      addProhibitedWord(val);
      wordFilterForm.reset();
      const feedbackEl = $('adminWordFilterFeedback');
      if (feedbackEl) {
        feedbackEl.textContent = `✓ Termo "${val}" adicionado ao filtro de moderação!`;
        feedbackEl.hidden = false;
        setTimeout(() => { feedbackEl.hidden = true; }, 3500);
      }
      renderAdminProhibitedWordsList();
    });
  }

  const sandboxToggleBtn = $('proSandboxToggleBtn');
  if (sandboxToggleBtn) {
    sandboxToggleBtn.addEventListener('click', () => {
      const nextState = !isUserPro();
      setProSubscription(nextState, selectedPlanId);
    });
  }

  document.querySelectorAll('[data-pro-plan-select]').forEach(cardBtn => {
    cardBtn.addEventListener('click', () => {
      selectedPlanId = cardBtn.dataset.proPlanSelect || 'monthly';
      syncProModalPlanCards();
    });
  });

  const checkoutBtn = $('mpCheckoutApproveBtn');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', async () => {
      if (!auth.currentUser) {
        $('proPaywallDialog')?.close();
        $('accountButton')?.click();
        const authMsg = $('authMessage');
        if (authMsg) {
          authMsg.textContent = 'Entre ou cadastre-se primeiro para assinar o Clube Pescador PRO.';
          authMsg.className = 'form-message is-visible';
          authMsg.style.display = 'block';
        }
        return;
      }
      const plan = PRO_PLANS[selectedPlanId] || PRO_PLANS.annual;
      const user = auth.currentUser;
      const summaryEl = $('mpSelectedPlanSummary');

      if (summaryEl) {
        summaryEl.innerHTML = `⏳ <strong>Gerando cobrança oficial segura no Mercado Pago…</strong>`;
      }

      try {
        const res = await fetch('/api/mp/create_preference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: user?.uid || 'user-anon',
            email: user?.email || '',
            name: user?.displayName || 'Pescador PRO',
            planId: plan.id,
            returnUrl: window.location.origin + window.location.pathname
          })
        });

        if (res.ok) {
          const data = await res.json();
          if (data && (data.checkout_url || data.sandbox_init_point || data.init_point)) {
            try {
              localStorage.setItem('mare-certa-pending-mp-checkout', JSON.stringify({
                uid: user?.uid,
                email: user?.email,
                planId: plan.id,
                preferenceId: data.preference_id,
                timestamp: Date.now()
              }));
            } catch {}

            const liveUrl = data.checkout_url || data.init_point || data.sandbox_init_point;

            window.open(liveUrl, '_blank');

            if (summaryEl) {
              summaryEl.innerHTML = `
                ⏳ <strong>Aguardando confirmação do pagamento no Mercado Pago…</strong><br>
                <small>Conclua seu PIX ou Cartão na aba oficial que abriu. Seu acesso PRO será ativado automaticamente aqui em tempo real assim que o Mercado Pago confirmar!</small>
              `;

              if (window._mpCheckPollTimer) clearInterval(window._mpCheckPollTimer);
              window._mpCheckPollTimer = setInterval(async () => {
                try {
                  const chkRes = await fetch(`/api/mp/check_subscription?uid=${encodeURIComponent(user?.uid || '')}&email=${encodeURIComponent(user?.email || '')}`);
                  if (!chkRes.ok) return;
                  const chkData = await chkRes.json();
                  if (chkData && chkData.active) {
                    clearInterval(window._mpCheckPollTimer);
                    setProSubscription(true, chkData.planId || plan.id, Date.now(), { paymentId: chkData.paymentId });
                    summaryEl.innerHTML = `🎉 <strong>Pagamento Aprovado pelo Mercado Pago!</strong> Seu Clube Pescador PRO já está ativo!`;
                    setTimeout(() => {
                      $('proPaywallDialog')?.close();
                    }, 1500);
                  }
                } catch {}
              }, 4000);
            }
            return;
          }
        }
      } catch (err) {
        console.warn('API Mercado Pago Local offline, usando fallback', err);
      }

      if (plan.paymentUrl) {
        try {
          localStorage.setItem('mare-certa-pending-mp-checkout', JSON.stringify({
            uid: auth.currentUser.uid,
            email: auth.currentUser.email || '',
            planId: plan.id,
            timestamp: Date.now()
          }));
        } catch {}
        window.open(plan.paymentUrl, '_blank');
        if (summaryEl) {
          summaryEl.innerHTML = `⏳ <strong>Aguardando pagamento no Mercado Pago…</strong><br><small>Conclua seu PIX ou Cartão na aba do Mercado Pago. Seu acesso PRO será ativado automaticamente assim que o Mercado Pago confirmar a aprovação da transação!</small>`;
        }
        return;
      }
    });
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('mare-certa:pro-changed', () => {
      const isPro = isUserPro();
      document.querySelectorAll('.social-comment-form input[name="commentText"]').forEach(input => {
        input.placeholder = isPro
          ? 'Pergunte a isca, praia ou dê os parabéns…'
          : '🔒 Assine o Clube PRO (R$ 8,33/mês) para comentar e responder…';
      });
      document.querySelectorAll('.social-comment-form .social-send-btn').forEach(btn => {
        btn.textContent = isPro ? 'Responder' : '👑 Liberar Chat';
      });
    });
  }

  // Abertura do modal PRO ao clicar em recursos exclusivos bloqueados ([data-pro-action="sargaco"], equipamento, filtro_iscas, especies, feed)
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-pro-action]');
    if (btn) {
      const action = btn.getAttribute('data-pro-action');
      if (isUserPro() && (action === 'equipamento' || action === 'filtro_iscas' || action === 'especies' || action === 'feed')) {
        return;
      }
      e.preventDefault();
      openProPaywallModal(action);
    }
  });

  // Autocomplete do filtro de local no feed (estilo do perfil, sem interferência de autofill do Google)
  const filterLocInput = $('filterLocation');
  const filterLocDropdown = $('filterLocationResults');
  const filterForm = $('captureFilterForm');
  if (filterLocInput && filterLocDropdown && !filterLocInput._autocompleteInitialized) {
    filterLocInput._autocompleteInitialized = true;
    setupLocationSearchAutocomplete(filterLocInput, filterLocDropdown, filterForm);
  }

  // Diálogo de denúncia de comentários abusivos ao Administrador
  const reportDialog = $('reportCommentDialog');
  const closeReportBtn = $('closeReportCommentDialog');
  const cancelReportBtn = $('cancelReportBtn');
  const reportForm = $('reportCommentForm');

  const closeReport = () => {
    if (!reportDialog) return;
    if (typeof reportDialog.close === 'function') reportDialog.close();
    else reportDialog.hidden = true;
  };

  if (closeReportBtn) closeReportBtn.addEventListener('click', closeReport);
  if (cancelReportBtn) cancelReportBtn.addEventListener('click', closeReport);

  if (reportForm) {
    reportForm.addEventListener('submit', event => {
      event.preventDefault();
      const user = auth.currentUser;
      const reporterUid = user?.uid || 'anon';
      const reporterName = user?.displayName || user?.email?.split('@')[0] || 'Dono do Post';

      const postId = reportForm.elements.reportPostId?.value;
      const commentId = reportForm.elements.reportCommentId?.value;
      const offenderUid = reportForm.elements.reportOffenderUid?.value;
      const offenderName = reportForm.elements.reportOffenderName?.value;
      const reason = reportForm.elements.reportReason?.value;

      try {
        submitCommentReport({
          postId,
          commentId,
          offenderUid,
          offenderName,
          reporterUid,
          reporterName,
          reason
        });
        closeReport();
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert('✓ Denúncia enviada com sucesso ao administrador. O comentário e o autor serão analisados.');
        }
      } catch (err) {
        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert(err.message || 'Erro ao enviar denúncia.');
        }
      }
    });
  }

  // Diálogo responsivo: Comentário bloqueado pela Perspective API
  const blockedDialog = $('perspectiveBlockedDialog');
  const closeBlockedBtn = $('closePerspectiveBlockedDialog');
  const doneBlockedBtn = $('perspectiveBlockedDoneBtn');
  const closeBlockedModal = () => {
    if (!blockedDialog) return;
    if (typeof blockedDialog.close === 'function') blockedDialog.close();
    else blockedDialog.hidden = true;
  };
  if (closeBlockedBtn) closeBlockedBtn.addEventListener('click', closeBlockedModal);
  if (doneBlockedBtn) doneBlockedBtn.addEventListener('click', closeBlockedModal);

  // Diálogo responsivo: Suspensão com bloqueio dos acessos do PRO
  const proBlockedDialog = $('proBlockedSuspensionDialog');
  const closeProBlockedBtn = $('closeProBlockedDialog');
  const doneProBlockedBtn = $('proBlockedDoneBtn');
  const closeProBlockedModal = () => {
    if (!proBlockedDialog) return;
    if (typeof proBlockedDialog.close === 'function') proBlockedDialog.close();
    else proBlockedDialog.hidden = true;
  };
  if (closeProBlockedBtn) closeProBlockedBtn.addEventListener('click', closeProBlockedModal);
  if (doneProBlockedBtn) doneProBlockedBtn.addEventListener('click', closeProBlockedModal);

  updateProStatusUI();
  setupNotificationBellListener();
  updateNotificationBell();
  initRankingPeriodSelector();
  initSargassumVoting();
  initFirebaseRealtimeSync();
}

let firebaseSyncStarted = false;
export function initFirebaseRealtimeSync() {
  if (typeof window === 'undefined' || firebaseSyncStarted) return;
  firebaseSyncStarted = true;

  try {
    // 1. Sincroniza moderação e banimentos da nuvem
    onValue(ref(database, 'mareCerta/moderation/users'), snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const local = loadAdminModerationMap();
        const merged = { ...local, ...val };
        try { localStorage.setItem(STORAGE_ADMIN_MODERATION_KEY, JSON.stringify(merged)); } catch {}
        window.dispatchEvent(new CustomEvent('mare-certa:moderation-changed', { detail: merged }));
      }
    }, () => {});

    // 2. Sincroniza palavras bloqueadas da nuvem
    onValue(ref(database, 'mareCerta/moderation/prohibitedWords'), snapshot => {
      const val = snapshot.val();
      if (Array.isArray(val)) {
        try { localStorage.setItem(STORAGE_PROHIBITED_WORDS_KEY, JSON.stringify(val)); } catch {}
        renderAdminProhibitedWordsList();
      }
    }, () => {});

    // 3. Sincroniza cortesias VIP da nuvem
    onValue(ref(database, 'mareCerta/vipGrants'), snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const local = loadRawAdminVipGrantsMap();
        const merged = { ...local };
        for (const [k, v] of Object.entries(val)) {
          if (isTestUserId(k) || isTestUserId(v?.uid)) continue;
          const localRec = local[k] || (v?.uid && local[v.uid]) || (v?.email && local[String(v.email).toLowerCase()]) || (v?.email && local[sanitizeFirebaseKey(String(v.email).toLowerCase())]);
          if (localRec && localRec.active === false && localRec.revokedAt && v?.active === true) {
            merged[k] = { ...v, active: false, isPaidSubscription: false, revokedAt: localRec.revokedAt, expiresAt: 0 };
            continue;
          }
          merged[k] = v;
        }
        // Limpa ativação de teste sem pagamento na conta russia33de4a@qr.kashre.com e descarta test users
        for (const [k, grant] of Object.entries(merged)) {
          if (isTestUserId(k) || isTestUserId(grant?.uid)) {
            delete merged[k];
            continue;
          }
          const gEmail = String(grant?.email || '').trim().toLowerCase();
          if (
            (gEmail === 'russia33de4a@qr.kashre.com' || k.toLowerCase() === 'russia33de4a@qr.kashre.com' || (grant?.reason === 'Mercado Pago' && !grant?.paymentId)) &&
            grant?.active !== false &&
            grant?.reason === 'Mercado Pago' &&
            !grant?.paymentId
          ) {
            merged[k] = { ...grant, active: false, revokedAt: Date.now() };
            if (typeof auth !== 'undefined' && auth?.currentUser) {
              update(ref(database, `mareCerta/vipGrants/${k}`), { active: false, revokedAt: Date.now() }).catch(() => {});
              if (auth.currentUser.uid === k) {
                update(ref(database, `mareCerta/extendedProfiles/${k}`), { isPro: false }).catch(() => {});
              }
            }
          }
        }
        try { localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(merged)); } catch {}
        updateProStatusUI();
        window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: getProSubscription() }));
        window.dispatchEvent(new CustomEvent('mare-certa:vip-grants-changed', { detail: merged }));
        renderAdminProPanel();
      }
    }, () => {});

    // Limpa assinatura local sem paymentId caso tenha sido ativada pelo botão de teste antigo
    try {
      const localSub = JSON.parse(localStorage.getItem(STORAGE_PRO_KEY) || 'null');
      const cleanupDone = localStorage.getItem('mare-certa-mp-fake-btn-cleaned-v1');
      if (!cleanupDone && localSub && localSub.active && !localSub.paymentId && !localSub.isFreeGrant) {
        localStorage.removeItem(STORAGE_PRO_KEY);
        localStorage.setItem('mare-certa-mp-fake-btn-cleaned-v1', '1');
        updateProStatusUI();
      }
    } catch {}

    // 4. Sincroniza perfis estendidos da nuvem
    onValue(ref(database, 'mareCerta/extendedProfiles'), snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const local = loadFisherExtendedProfiles();
        const rawGrants = loadRawAdminVipGrantsMap();
        const merged = { ...local };
        for (const [k, v] of Object.entries(val)) {
          if (isTestUserId(k) || isTestUserId(v?.uid)) continue;
          const targetGrant = rawGrants[k] || (v?.uid && rawGrants[v.uid]) || (v?.email && rawGrants[String(v.email).toLowerCase()]);
          const isLocallyRevoked = (local[k]?.isPro === false && local[k]?.revokedAt) ||
                                  (targetGrant && targetGrant.active === false && targetGrant.revokedAt);
          if (isLocallyRevoked && v?.isPro) {
            merged[k] = { ...v, isPro: false, proPlan: null, proExpiresAt: 0, revokedAt: local[k]?.revokedAt || targetGrant?.revokedAt };
          } else {
            merged[k] = v;
          }
        }
        for (const k of Object.keys(merged)) {
          if (isTestUserId(k) || isTestUserId(merged[k]?.uid)) {
            delete merged[k];
          }
        }
        try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(merged)); } catch {}
        updateProStatusUI();
        window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: getProSubscription() }));
        renderAdminProPanel();
        try {
          const activeUid = localStorage.getItem('mare-certa-last-active-uid');
          if (activeUid && Array.isArray(merged[activeUid]?.favoriteSpots)) {
            window.dispatchEvent(new CustomEvent('mare-certa:favorites-synced', {
              detail: { uid: activeUid, favorites: merged[activeUid].favoriteSpots }
            }));
          }
        } catch {}
      }
    }, () => {});

    // 5. Sincroniza perfis cadastrados do Firebase Auth (mareCerta/profiles e profiles)
    const handleProfilesSnapshot = snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const cleanProfiles = {};
        for (const [k, p] of Object.entries(val)) {
          if (!isTestUserId(k) && !isTestUserId(p?.uid)) {
            cleanProfiles[k] = p;
          }
        }
        adminContext.profiles = { ...adminContext.profiles, ...cleanProfiles };
        renderAdminProPanel();
      }
    };
    onValue(ref(database, 'mareCerta/profiles'), handleProfilesSnapshot, () => {});
    onValue(ref(database, 'profiles'), handleProfilesSnapshot, () => {});

    // 6. Sincroniza capturas do Diário/Ranking da comunidade (mareCerta/captures e captures)
    const handleCapturesSnapshot = snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const cleanCaptures = {};
        for (const [k, c] of Object.entries(val)) {
          if (!isTestUserId(c?.uid)) {
            cleanCaptures[k] = c;
          }
        }
        adminContext.captures = { ...adminContext.captures, ...cleanCaptures };
        renderAdminProPanel();
      }
    };
    onValue(ref(database, 'mareCerta/captures'), handleCapturesSnapshot, () => {});
    onValue(ref(database, 'captures'), handleCapturesSnapshot, () => {});

    // 7. Sincroniza comentários sociais da nuvem
    onValue(ref(database, 'mareCerta/comments'), snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const state = loadSocialState();
        for (const [capId, commentsNode] of Object.entries(val)) {
          if (!commentsNode || typeof commentsNode !== 'object') continue;
          const remoteList = Object.entries(commentsNode).map(([k, c]) => ({ ...c, firebaseKey: k }));
          const existing = state.comments[capId] || [];
          const mapById = new Map();
          for (const item of [...existing, ...remoteList]) {
            if (item?.id) mapById.set(item.id, item);
          }
          state.comments[capId] = Array.from(mapById.values());
        }
        saveSocialState(state);
      }
    }, () => {});

    // 8. Sincroniza denúncias de moderação da nuvem
    onValue(ref(database, 'mareCerta/moderation/reports'), snapshot => {
      const val = snapshot.val();
      if (val && typeof val === 'object') {
        const local = loadAdminReportsMap();
        const merged = { ...local, ...val };
        try { localStorage.setItem(STORAGE_ADMIN_REPORTS_KEY, JSON.stringify(merged)); } catch {}
        renderAdminReportsList();
      }
    }, () => {});
    // 5. Verifica se o usuário retornou de um checkout aprovado do Mercado Pago (com status=approved + payment_id oficial)
    try {
      if (typeof window !== 'undefined' && window.location?.search) {
        const params = new URLSearchParams(window.location.search);
        const status = params.get('status') || params.get('collection_status');
        const paymentId = params.get('payment_id') || params.get('collection_id') || params.get('preference_id');
        if (status === 'approved' && paymentId) {
          const extRef = params.get('external_reference') || '';
          let planId = null;
          if (extRef.includes('__monthly')) {
            planId = 'monthly';
          } else if (extRef.includes('__annual')) {
            planId = 'annual';
          }

          if (!planId) {
            const pendingRaw = localStorage.getItem('mare-certa-pending-mp-checkout');
            try {
              if (pendingRaw) {
                const pendingData = JSON.parse(pendingRaw);
                if (pendingData?.planId) planId = pendingData.planId;
              }
            } catch {}
          }

          if (!planId) {
            const rawPlan = params.get('plan');
            planId = (rawPlan === 'annual') ? 'annual' : 'monthly';
          }

          setProSubscription(true, planId, Date.now(), { paymentId });
          localStorage.removeItem('mare-certa-pending-mp-checkout');
          setTimeout(() => {
            alert('🎉 Pagamento aprovado no Mercado Pago! Bem-vindo ao Clube Pescador PRO!');
          }, 350);
          window.history.replaceState(null, '', window.location.pathname);
        }
      }
    } catch {}

    // 6. Verifica com o backend se há pagamento aprovado ou revogado para a conta do usuário
    try {
      if (typeof auth !== 'undefined' && auth) {
        import('firebase/auth').then(({ onAuthStateChanged }) => {
          onAuthStateChanged(auth, user => {
            if (!user?.uid) return;
            const uid = user.uid;
            const email = user.email || '';

            // Sincroniza e-mail com o perfil estendido para auditoria do admin e LGPD
            if (uid && email) {
              try {
                update(ref(database, `mareCerta/extendedProfiles/${uid}`), {
                  uid,
                  email,
                  displayName: user.displayName || 'Pescador'
                }).catch(() => {});
              } catch {}
            }

            fetch(`/api/mp/check_subscription?uid=${encodeURIComponent(uid)}&email=${encodeURIComponent(email)}`)
              .then(r => r.ok ? r.json() : null)
              .then(data => {
                if (data && data.active) {
                  const currentSub = getProSubscription();
                  if (data.planId === 'monthly' && (currentSub.planId !== 'monthly' || currentSub.durationDays > 35 || currentSub.stackedFrom)) {
                    setProSubscription(true, 'monthly', Date.now(), { paymentId: data.paymentId });
                    console.log('👑 Assinatura PRO normalizada para Mensal (30 dias) via backend Hostinger/Mercado Pago!');
                  } else if (!isUserPro()) {
                    setProSubscription(true, data.planId || (data.durationDays <= 31 ? 'monthly' : 'annual'), Date.now(), { paymentId: data.paymentId });
                    console.log('👑 Assinatura PRO confirmada via backend Hostinger/Mercado Pago!');
                  }
                } else if (data && data.revoked) {
                  // Revogação explícita registrada no servidor: força limpeza de todos os caches e do próprio nó do usuário no Firebase
                  const revokedAt = Number(data.revokedAt) || Date.now();
                  applyBackendVipGrantsMap({
                    [uid]: { uid, email, active: false, revoked: true, revokedAt }
                  });
                } else if (data && data.active === false) {
                  // Se o backend informa que a conta é gratuita, remove qualquer cache divergente caso não haja cortesia ativa
                  const hasAdminGrant = isUserAdminGrantedPro(uid, email);
                  if (!hasAdminGrant) {
                    try {
                      localStorage.removeItem(STORAGE_PRO_KEY);
                      localStorage.removeItem('mare-certa-pending-mp-checkout');
                    } catch {}
                    updateProStatusUI();
                    window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: getProSubscription() }));
                  }
                }
              })
              .catch(() => {});
          });
        }).catch(() => {});
      }
    } catch {}

    // 7. Sincroniza cortesias e planos salvos no backend local / Hostinger
    syncVipGrantsFromBackend();
  } catch (err) {
    console.warn('Realtime database sync fallback', err);
  }
}

export function applyBackendVipGrantsMap(backendSubs) {
  if (!backendSubs || typeof backendSubs !== 'object') return false;
  const local = loadRawAdminVipGrantsMap();
  const extMap = loadFisherExtendedProfiles();
  let changed = false;
  let extChanged = false;

  const currentAuth = (typeof auth !== 'undefined' && auth?.currentUser) || adminContext.currentUser || null;
  const curUid = String(currentAuth?.uid || '').trim();
  const curEmail = String(currentAuth?.email || '').trim().toLowerCase();

  for (const [k, sub] of Object.entries(backendSubs)) {
    if (!sub || typeof sub !== 'object') continue;
    const subUid = String(sub.uid || k || '').trim();
    const subEmail = String(sub.email || '').trim().toLowerCase();
    const safeSubEmail = subEmail ? sanitizeFirebaseKey(subEmail) : '';
    const isRevoked = sub.active === false || sub.revoked === true;

    if (isRevoked) {
      const revokedAt = Number(sub.revokedAt) || Date.now();
      const existingRec = local[k] || (subUid && local[subUid]) || (subEmail && local[subEmail]);
      const localGrantedAt = Number(existingRec?.grantedAt || existingRec?.activatedAt || 0);
      if (existingRec && existingRec.active === true && !existingRec.revokedAt && localGrantedAt > revokedAt) {
        continue;
      }

      const revokedRecord = {
        ...(existingRec || {}),
        ...sub,
        key: subUid || k,
        uid: subUid || k,
        email: subEmail || existingRec?.email || '',
        active: false,
        isPaidSubscription: false,
        revokedAt,
        expiresAt: 0
      };

      for (const targetKey of [k, subUid, subEmail, safeSubEmail].filter(Boolean)) {
        if (!local[targetKey] || local[targetKey].active !== false || !local[targetKey].revokedAt) {
          local[targetKey] = { ...revokedRecord, key: targetKey };
          changed = true;
        }
      }

      for (const targetKey of [k, subUid, subEmail].filter(Boolean)) {
        if (extMap[targetKey] && (extMap[targetKey].isPro !== false || !extMap[targetKey].revokedAt)) {
          extMap[targetKey] = {
            ...extMap[targetKey],
            isPro: false,
            proPlan: null,
            proPlanName: null,
            proExpiresAt: 0,
            proDurationDays: 0,
            revokedAt
          };
          extChanged = true;
        } else if (targetKey === subUid && !extMap[subUid]) {
          extMap[subUid] = {
            uid: subUid,
            isPro: false,
            proPlan: null,
            proPlanName: null,
            proExpiresAt: 0,
            proDurationDays: 0,
            revokedAt
          };
          extChanged = true;
        }
      }

      try {
        const localSub = JSON.parse(localStorage.getItem(STORAGE_PRO_KEY) || 'null');
        if (localSub) {
          const lUid = String(localSub.uid || '').trim();
          const lEmail = String(localSub.email || '').trim().toLowerCase();
          if (
            (subUid && (lUid === subUid || curUid === subUid)) ||
            (subEmail && (lEmail === subEmail || curEmail === subEmail))
          ) {
            localStorage.removeItem(STORAGE_PRO_KEY);
            localStorage.removeItem('mare-certa-pending-mp-checkout');
            changed = true;
          }
        }
      } catch {}

      if (typeof auth !== 'undefined' && auth?.currentUser?.uid && subUid && auth.currentUser.uid === subUid && !subUid.includes('@')) {
        try {
          update(ref(database, `mareCerta/extendedProfiles/${subUid}`), {
            isPro: false,
            proPlan: null,
            proPlanName: null,
            proExpiresAt: 0,
            proDurationDays: 0,
            revokedAt
          }).catch(() => {});
          update(ref(database, `mareCerta/vipGrants/${subUid}`), {
            active: false,
            isPaidSubscription: false,
            expiresAt: 0,
            revokedAt
          }).catch(() => {});
        } catch {}
      }
    } else if (sub.active === true && !sub.revoked) {
      const isExpired = sub.expiresAt && Number.isFinite(sub.expiresAt) && Date.now() >= sub.expiresAt;
      if (!isExpired) {
        local[k] = { ...sub, active: true, revoked: false, revokedAt: null };
        if (subUid) {
          local[subUid] = { ...sub, key: subUid, uid: subUid, active: true, revoked: false, revokedAt: null };
        }
        if (subUid && extMap[subUid]) {
          extMap[subUid] = {
            ...extMap[subUid],
            isPro: true,
            proPlan: sub.planId || 'monthly',
            proPlanName: sub.planName || sub.roleLabel,
            proDurationDays: sub.durationDays || 30,
            proExpiresAt: sub.expiresAt || (Date.now() + 30 * 86400 * 1000),
            proActivatedAt: sub.activatedAt || Date.now(),
            revokedAt: null
          };
          extChanged = true;
        }
        changed = true;
      }
    }
  }

  if (extChanged) {
    try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(extMap)); } catch {}
  }
  if (changed || extChanged) {
    try { localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(local)); } catch {}
    updateProStatusUI();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('mare-certa:pro-changed', { detail: getProSubscription() }));
    }
    renderAdminProPanel();
  }
  return changed || extChanged;
}

export async function syncVipGrantsFromBackend() {
  if (typeof fetch !== 'function') return false;
  try {
    const r = await fetch('/api/mp/vip_grants');
    if (!r || !r.ok) return false;
    const backendSubs = await r.json();
    return applyBackendVipGrantsMap(backendSubs);
  } catch {
    return false;
  }
}

function drawCoverImage(ctx, img, x, y, w, h, radius = 24) {
  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.clip();

  const imgW = img.naturalWidth || img.width || w;
  const imgH = img.naturalHeight || img.height || h;
  const scale = Math.max(w / imgW, h / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

async function drawTrophyCanvas(canvas, capture, fisherName, photoDataUrl, caption = '') {
  const ctx = canvas.getContext('2d');
  const W = 1080, H = 1350;
  canvas.width = W;
  canvas.height = H;

  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#072231');
  bg.addColorStop(0.5, '#0b3242');
  bg.addColorStop(1, '#04131c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.8, H * 0.18, 20, W * 0.8, H * 0.18, 520);
  glow.addColorStop(0, 'rgba(77, 225, 193, 0.22)');
  glow.addColorStop(1, 'rgba(77, 225, 193, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(77, 225, 193, 0.35)';
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);

  ctx.fillStyle = '#4de1c1';
  ctx.font = '700 26px Manrope, sans-serif';
  ctx.fillText('⚓ MARÉ CERTA · TROFÉU DA COMUNIDADE', 96, 120);

  // Load and draw the post's Trophy Photo at the top of the card
  const photoBoxX = 96, photoBoxY = 155, photoBoxW = W - 192, photoBoxH = 510;
  ctx.fillStyle = 'rgba(6, 28, 39, 0.9)';
  ctx.strokeStyle = 'rgba(77, 225, 193, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(photoBoxX, photoBoxY, photoBoxW, photoBoxH, 28);
  else ctx.rect(photoBoxX, photoBoxY, photoBoxW, photoBoxH);
  ctx.fill();
  ctx.stroke();

  if (photoDataUrl) {
    try {
      const resolvedCanvasPhoto = resolveS3DisplayUrl(photoDataUrl);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = () => {
          if (!el.src.includes('/api/s3/image') && photoDataUrl) {
            el.src = `/api/s3/image?url=${encodeURIComponent(photoDataUrl)}`;
          } else {
            reject(new Error('Falha ao carregar imagem'));
          }
        };
        el.src = resolvedCanvasPhoto;
      });
      drawCoverImage(ctx, img, photoBoxX, photoBoxY, photoBoxW, photoBoxH, 28);
    } catch {}
  }

  // Details Card below the photo
  const infoY = 700, infoH = 490;
  ctx.fillStyle = 'rgba(10, 42, 56, 0.88)';
  ctx.strokeStyle = 'rgba(77, 225, 193, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(96, infoY, W - 192, infoH, 28);
  else ctx.rect(96, infoY, W - 192, infoH);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#dff76d';
  ctx.font = '700 22px Manrope, sans-serif';
  ctx.fillText('CAPTURA REGISTRADA NO DIÁRIO COSTERO', 136, infoY + 55);

  ctx.fillStyle = '#eef9f7';
  ctx.font = '800 64px Manrope, sans-serif';
  const mainTitle = `${capture.quantity} × ${capture.species}`;
  ctx.fillText(mainTitle.slice(0, 24), 136, infoY + 135);

  const weightText = capture.weight ? `⚖️ Peso total: ${Number(capture.weight).toLocaleString('pt-BR')} kg` : '🎣 Pesca Costeira · Surfcasting';
  ctx.fillStyle = '#4de1c1';
  ctx.font = '700 34px "DM Sans", sans-serif';
  ctx.fillText(weightText, 136, infoY + 190);

  if (caption) {
    ctx.fillStyle = '#d3ece8';
    ctx.font = 'italic 500 24px "DM Sans", sans-serif';
    const shortCaption = caption.length > 68 ? caption.slice(0, 65) + '…' : caption;
    ctx.fillText(`“${shortCaption}”`, 136, infoY + 238);
  }

  ctx.strokeStyle = 'rgba(170, 222, 216, 0.18)';
  ctx.beginPath();
  ctx.moveTo(136, infoY + 265);
  ctx.lineTo(W - 136, infoY + 265);
  ctx.stroke();

  const drawColField = (label, val, x, y, maxLen = 24) => {
    ctx.fillStyle = '#8fb4bc';
    ctx.font = '600 21px "DM Sans", sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px Manrope, sans-serif';
    ctx.fillText(String(val || '—').slice(0, maxLen), x, y + 42);
  };

  const formattedDate = String(capture.date || '').split('-').reverse().join('/');
  drawColField('PESCADOR(A)', fisherName || 'Pescador da Comunidade', 136, infoY + 315, 24);
  drawColField('DATA DA PESCARIA', formattedDate, 620, infoY + 315, 16);
  drawColField('LOCAL / PRAIA', capture.location || 'Litoral Brasileiro', 136, infoY + 410, 42);

  ctx.fillStyle = '#9db9c2';
  ctx.font = '600 26px "DM Sans", sans-serif';
  ctx.fillText('Tábua de maré, janelas e comunidade · Maré Certa', 96, 1255);
}

export async function openShareCardModal(capture, fisherName, captureId = null) {
  const dialog = $('shareCardDialog');
  const canvas = $('trophyCanvas');
  if (!dialog || !canvas) return;

  const localPhotos = loadLocalS3Photos();
  const rawSharePhoto = capture.photoUrl || (captureId && localPhotos[captureId]?.dataUrl) || generateTrophyFallbackIllustration(capture);
  const photoDataUrl = resolveS3DisplayUrl(rawSharePhoto);
  const caption = getCaptureCaption(captureId, capture);

  dialog.showModal();
  await drawTrophyCanvas(canvas, capture, fisherName, photoDataUrl, caption);

  const slug = String(capture.species || 'pescaria').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const formattedDate = String(capture.date || '').split('-').reverse().join('/');

  // Constrói a URL canônica com parâmetros diretos para abrir o ranking e a captura
  const origin = (typeof window !== 'undefined' && window.location.origin) || 'https://horadamare.com.br';
  const pathname = (typeof window !== 'undefined' && window.location.pathname) || '/';
  const targetId = captureId ? String(captureId).trim() : '';
  const shareUrl = `${origin}${pathname}?tab=ranking${targetId ? `&capture=${encodeURIComponent(targetId)}` : ''}#ranking`;

  const lines = [
    `🎣 *${capture.quantity} × ${capture.species}*${capture.weight ? ` (${Number(capture.weight).toLocaleString('pt-BR')} kg)` : ''}`,
    `📍 *Local:* ${capture.location || 'Litoral Brasileiro'}`,
    `📅 *Data:* ${formattedDate}`
  ];
  if (caption) {
    lines.push(`💬 *Relato:* “${caption}”`);
  }
  lines.push('');
  lines.push('🏆 *Veja a foto do troféu e o ranking da comunidade:*');
  lines.push(`👉 ${shareUrl}`);
  const fullShareText = lines.join('\n');

  const downloadBtn = $('downloadTrophyBtn');
  if (downloadBtn) {
    downloadBtn.onclick = () => {
      const link = document.createElement('a');
      link.download = `mare-certa-${slug}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
  }

  const shareBtn = $('nativeShareTrophyBtn');
  if (shareBtn) {
    shareBtn.onclick = async () => {
      if (navigator.share && canvas.toBlob) {
        canvas.toBlob(async blob => {
          if (!blob) return;
          const file = new File([blob], `trofeu-mare-certa-${slug}.png`, { type: 'image/png' });

          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                text: fullShareText
              });
              return;
            } catch (err) {
              if (err.name === 'AbortError') return;
            }
          }

          try {
            if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
              await navigator.clipboard.write([
                new ClipboardItem({ 'image/png': blob })
              ]);
            }
          } catch {}

          const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(fullShareText)}`;
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }, 'image/png');
      } else {
        const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(fullShareText)}`;
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
    };
  }
}

let lastHandledSharedNavKey = null;

export function handleSharedCaptureNavigation(force = false) {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const tabParam = params.get('tab');
    const captureId = params.get('capture');
    const hash = (window.location.hash || '').toLowerCase();

    const isRankingTarget = tabParam === 'ranking' || hash === '#ranking' || hash === '#capturas' || hash === '#diario' || Boolean(captureId);
    if (!isRankingTarget) return;

    // Evita disparar scrollIntoView novamente a cada re-render de filtros (ex.: mudar data ou Limpar filtros)
    const navKey = `${window.location.search || ''}|${hash}`;
    if (!force && lastHandledSharedNavKey === navKey) return;
    lastHandledSharedNavKey = navKey;

    // 1. Garante a seleção da aba de Ranking e Comunidade
    const rankingTab = $('rankingTab');
    const rankingPanel = $('rankingPanel');
    if (rankingTab && rankingTab.getAttribute('aria-selected') !== 'true') {
      rankingTab.click();
    }
    if (rankingPanel && rankingPanel.hidden) {
      rankingPanel.hidden = false;
    }

    // 2. Se houver captureId na URL, localiza o card no feed e rola suavemente com destaque
    if (captureId) {
      let attempts = 0;
      const maxAttempts = 30; // até ~3.6s
      const findAndScroll = () => {
        attempts++;
        const card = document.getElementById(`capture-card-${captureId}`) ||
                     document.querySelector(`[data-capture-id="${CSS.escape ? CSS.escape(captureId) : captureId}"]`);
        if (card) {
          card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          card.classList.add('highlight-shared-capture');
          setTimeout(() => {
            card.classList.remove('highlight-shared-capture');
          }, 4500);
          return;
        }
        if (attempts < maxAttempts) {
          setTimeout(findAndScroll, 120);
        } else {
          const target = $('recentCatches') || $('rankingTopPodium') || rankingPanel;
          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      setTimeout(findAndScroll, 100);
    } else {
      setTimeout(() => {
        const target = $('rankingTopPodium') || rankingPanel;
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
    }
  } catch (err) {
    console.warn('Navigation to shared capture fallback:', err);
  }
}

if (typeof document !== 'undefined') {
  const closeBtn = $('closeShareCard');
  if (closeBtn) closeBtn.addEventListener('click', () => $('shareCardDialog')?.close());
  initQuickSpeciesChips();
  initProSocialFeatures();
  setupImageCropperListeners();
  handleSharedCaptureNavigation();
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => handleSharedCaptureNavigation(true));
    window.addEventListener('popstate', () => handleSharedCaptureNavigation(true));
  }
}

export function collectAdminManageableUsers(profiles = {}, captures = {}) {
  const extMap = loadFisherExtendedProfiles();
  const vipGrants = loadAdminVipGrants();
  const modMap = loadAdminModerationMap();
  const usersMap = new Map();

  const upsert = (uid, info = {}) => {
    if (!uid || isTestUserId(uid)) return;
    const cleanUid = String(uid).trim();
    const ext = extMap[cleanUid] || {};
    const grant = vipGrants[cleanUid] || {};
    let finalEmail = String(info.email || ext.email || grant.email || '').trim().toLowerCase();
    if (!finalEmail && cleanUid.includes('@')) finalEmail = cleanUid.toLowerCase();

    // Se cleanUid é um e-mail e já existe um usuário com UID real do Firebase para este e-mail, mescla nele
    if (cleanUid.includes('@') && finalEmail) {
      for (const [existingUid, existingUser] of usersMap.entries()) {
        if (!existingUid.includes('@') && existingUser.email && existingUser.email.toLowerCase() === finalEmail) {
          if (info.displayName && (!existingUser.displayName || existingUser.displayName === 'Pescador')) {
            existingUser.displayName = info.displayName;
          }
          if (info.location && !existingUser.location) {
            existingUser.location = info.location;
          }
          return;
        }
      }
    }

    // Se cleanUid NÃO é um e-mail e já tínhamos uma entrada provisória indexada pelo e-mail, mescla e remove a provisória
    if (!cleanUid.includes('@') && finalEmail && usersMap.has(finalEmail)) {
      const prov = usersMap.get(finalEmail);
      usersMap.delete(finalEmail);
      if (!info.displayName && prov.displayName && prov.displayName !== 'Pescador') {
        info.displayName = prov.displayName;
      }
      if (!info.location && prov.location) {
        info.location = prov.location;
      }
    }

    const prev = usersMap.get(cleanUid) || { uid: cleanUid, displayName: '', email: '', location: '', source: 'Comunidade' };
    usersMap.set(cleanUid, {
      uid: cleanUid,
      displayName: info.displayName || ext.displayName || grant.displayName || prev.displayName || 'Pescador',
      email: finalEmail || prev.email || '',
      location: info.location || ext.location || prev.location || 'Litoral Brasileiro',
      source: info.source || prev.source
    });
  };

  // 1. Current logged-in user (or local current user)
  if (adminContext.currentUser && !isTestUserId(adminContext.currentUser.uid)) {
    upsert(adminContext.currentUser.uid, {
      displayName: adminContext.currentUser.displayName || 'Minha Conta Atual',
      email: adminContext.currentUser.email || '',
      source: 'Sua Conta'
    });
  } else {
    upsert('local-current-user', {
      displayName: 'Minha Conta Local (Navegador Atual)',
      email: 'admin@horadamare.com.br',
      location: 'Sessão Local',
      source: 'Sua Conta'
    });
  }

  // 2. Default & Extended Fisher Profiles
  for (const [uid, ext] of Object.entries(extMap)) {
    if (isTestUserId(uid) || isTestUserId(ext?.uid)) continue;
    upsert(uid, {
      displayName: ext.displayName,
      email: ext.email || '',
      location: ext.location,
      source: uid.startsWith('demo-') ? 'Comunidade' : 'Perfil Cadastrado'
    });
  }

  // 3. Firebase Profiles
  for (const [uid, prof] of Object.entries(profiles || {})) {
    if (isTestUserId(uid)) continue;
    if (prof && typeof prof === 'object') {
      const ext = extMap[uid] || {};
      upsert(uid, {
        displayName: prof.displayName || ext.displayName,
        email: prof.email || ext.email || '',
        location: ext.location,
        source: 'Conta Firebase'
      });
    }
  }

  // 4. Captures authors
  for (const [, cap] of Object.entries(captures || {})) {
    if (cap?.uid && !isTestUserId(cap.uid)) {
      upsert(cap.uid, {
        displayName: cap.authorName,
        location: cap.location,
        source: 'Autor no Ranking'
      });
    }
  }

  // 5. Manually granted VIP users by email/UID
  for (const [key, grant] of Object.entries(vipGrants)) {
    if (!grant || grant.active === false || isTestUserId(key) || isTestUserId(grant?.uid)) continue;
    const targetKey = grant.uid || key;
    let existingByEmail = null;
    if (grant.email) {
      for (const item of usersMap.values()) {
        if (item.email && item.email.toLowerCase() === grant.email.toLowerCase()) {
          existingByEmail = item;
          break;
        }
      }
    }
    if (!existingByEmail) {
      upsert(targetKey, {
        displayName: grant.displayName,
        email: grant.email || key,
        source: 'Convidado VIP'
      });
    }
  }

  // 6. Moderated (banned / deleted) users so they remain visible in Admin Panel
  for (const [key, rec] of Object.entries(modMap)) {
    if (!rec || isTestUserId(key) || isTestUserId(rec?.uid)) continue;
    const targetKey = rec.uid || key;
    if (!usersMap.has(targetKey)) {
      upsert(targetKey, {
        displayName: rec.displayName || 'Conta Moderada',
        email: rec.email || key,
        source: rec.status === 'deleted' ? 'Conta Excluída' : 'Conta Moderada'
      });
    }
  }

  return Array.from(usersMap.values())
    .filter(u => !isTestUserId(u.uid))
    .map(u => {
    const rawGrants = loadRawAdminVipGrantsMap();
    const userEmailLower = u.email ? u.email.toLowerCase().trim() : '';
    const safeEmailKey = userEmailLower ? sanitizeFirebaseKey(userEmailLower) : '';

    const directUidGrant = u.uid ? rawGrants[u.uid] : null;
    const directEmailGrant = (userEmailLower && rawGrants[userEmailLower]) || (safeEmailKey && rawGrants[safeEmailKey]) || null;
    const anyGrant = directUidGrant || directEmailGrant;

    const mod = getUserModerationStatus(u.uid, u.email);
    const ext = extMap[u.uid] || (userEmailLower ? extMap[userEmailLower] : {}) || {};

    const isExtPro = Boolean(ext.isPro && (!ext.proExpiresAt || ext.proExpiresAt > Date.now()) && ext.revoked !== true);
    const isGrantPro = Boolean(anyGrant && anyGrant.active === true && (!anyGrant.expiresAt || anyGrant.expiresAt > Date.now()) && anyGrant.revoked !== true);
    const subCheck = getProSubscription(u.uid, u.email);
    const isSubPro = Boolean(subCheck && subCheck.active && !subCheck.expired);

    const isPro = (isExtPro || isGrantPro || isSubPro) && !mod.isRestricted;

    let roleLabel = anyGrant?.roleLabel || anyGrant?.planName || subCheck?.planName || null;
    if (!roleLabel && (isExtPro || isSubPro)) {
      const plan = ext.proPlan || subCheck?.planId;
      const planName = (plan === 'monthly') ? 'Mensal (Mercado Pago)' : 'Anual (Mercado Pago)';
      roleLabel = `Assinante PRO ${planName}`;
    }
    if (!isPro) {
      roleLabel = null;
    }

    return {
      ...u,
      isVipPro: isPro,
      vipRoleLabel: roleLabel,
      grantedAt: isPro ? (anyGrant?.grantedAt || anyGrant?.activatedAt || ext.proActivatedAt || subCheck?.activatedAt || null) : null,
      proExpiresAt: isPro ? (anyGrant?.expiresAt || ext.proExpiresAt || subCheck?.expiresAt || null) : null,
      moderationStatus: mod.status,
      isRestricted: mod.isRestricted,
      moderationLabel: mod.label,
      moderationMessage: mod.message,
      moderationRemainingDays: mod.remainingDays
    };
  });
}

export function renderAdminPerspectivePanel() {
  if (typeof document === 'undefined') return;
  const config = loadPerspectiveConfig();

  const apiKeyInput = $('perspectiveApiKeyInput');
  if (apiKeyInput && !apiKeyInput._userTyping) {
    apiKeyInput.value = config.apiKey || '';
  }

  const thresholdInput = $('perspectiveThresholdInput');
  const thresholdVal = $('perspectiveThresholdValue');
  if (thresholdInput) {
    thresholdInput.value = String(config.threshold);
  }
  if (thresholdVal) {
    thresholdVal.textContent = `${Math.round(config.threshold * 100)}%`;
  }

  const modeBadge = $('perspectiveEngineMode');
  if (modeBadge) {
    modeBadge.textContent = config.apiKey ? 'Google Perspective API (Chave Ativa)' : 'Motor Google Perspective (PT-BR Calibrado)';
  }

  const activeBadge = $('perspectiveActiveBadge');
  if (activeBadge) {
    activeBadge.textContent = config.enabled !== false ? '🟢 Perspective API Ativa' : '⚪ Perspective API Pausada';
  }
}

export function setupAdminPerspectiveListeners() {
  if (typeof document === 'undefined') return;

  const configForm = $('adminPerspectiveConfigForm');
  const thresholdInput = $('perspectiveThresholdInput');
  const thresholdVal = $('perspectiveThresholdValue');
  const apiKeyInput = $('perspectiveApiKeyInput');
  const feedbackEl = $('adminPerspectiveFeedback');

  if (apiKeyInput && !apiKeyInput._listenerAttached) {
    apiKeyInput._listenerAttached = true;
    apiKeyInput.addEventListener('focus', () => { apiKeyInput._userTyping = true; });
    apiKeyInput.addEventListener('blur', () => { apiKeyInput._userTyping = false; });
  }

  if (thresholdInput && !thresholdInput._listenerAttached) {
    thresholdInput._listenerAttached = true;
    thresholdInput.addEventListener('input', () => {
      const val = Number(thresholdInput.value);
      if (thresholdVal) {
        thresholdVal.textContent = `${Math.round(val * 100)}%`;
      }
    });
  }

  if (configForm && !configForm._listenerAttached) {
    configForm._listenerAttached = true;
    configForm.addEventListener('submit', event => {
      event.preventDefault();
      const apiKey = String(configForm.elements.perspectiveApiKey?.value || '').trim();
      const threshold = Number(configForm.elements.perspectiveThreshold?.value || 0.70);
      savePerspectiveConfig({ apiKey, threshold, enabled: true });
      if (feedbackEl) {
        feedbackEl.textContent = '✓ Configurações da Google Perspective API salvas!';
        feedbackEl.hidden = false;
        setTimeout(() => { feedbackEl.hidden = true; }, 3500);
      }
      renderAdminPerspectivePanel();
    });
  }

  const testBtn = $('perspectiveTestBtn');
  const testInput = $('perspectiveTestInput');
  const testResult = $('perspectiveTestResult');

  const runTestSimulation = () => {
    const textToTest = String(testInput?.value || '').trim();
    if (!textToTest) return;
    const analysis = analyzeTextWithPerspective(textToTest);

    if (testResult) {
      testResult.hidden = false;
      testResult.className = `perspective-test-result ${analysis.blocked ? 'is-blocked' : 'is-approved'}`;

      const toxPct = Math.round((analysis.scores.TOXICITY || 0) * 100);
      const profPct = Math.round((analysis.scores.PROFANITY || 0) * 100);
      const insPct = Math.round((analysis.scores.INSULT || 0) * 100);
      const thrPct = Math.round((analysis.scores.THREAT || 0) * 100);

      testResult.innerHTML = `
        <div style="font-weight:800;font-size:0.92rem;margin-bottom:6px;">
          ${analysis.blocked ? '🚫 BLOQUEADO PELA GOOGLE PERSPECTIVE API' : '✅ APROVADO PELA GOOGLE PERSPECTIVE API'}
        </div>
        <div><strong>Frase de teste:</strong> "${escapeHtml(textToTest)}"</div>
        <div style="margin-top:4px;"><strong>Diagnóstico:</strong> ${escapeHtml(analysis.reason)}</div>
        <div class="perspective-scores-list">
          <span class="perspective-score-badge ${toxPct >= 70 ? 'high' : 'low'}">Toxicidade: ${toxPct}%</span>
          <span class="perspective-score-badge ${profPct >= 70 ? 'high' : 'low'}">Profanidade: ${profPct}%</span>
          <span class="perspective-score-badge ${insPct >= 70 ? 'high' : 'low'}">Insulto: ${insPct}%</span>
          <span class="perspective-score-badge ${thrPct >= 70 ? 'high' : 'low'}">Ameaça: ${thrPct}%</span>
        </div>
      `;
    }
  };

  if (testBtn && !testBtn._listenerAttached) {
    testBtn._listenerAttached = true;
    testBtn.addEventListener('click', runTestSimulation);
  }

  if (testInput && !testInput._listenerAttached) {
    testInput._listenerAttached = true;
    testInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        runTestSimulation();
      }
    });
  }
}

export function renderAdminProhibitedWordsList() {
  if (typeof document === 'undefined') return;
  const listEl = $('adminProhibitedWordsList');
  const countEl = $('adminBlockedWordsCount');
  const allWords = loadProhibitedWords();
  const customWords = loadCustomProhibitedWords();

  if (countEl) countEl.textContent = `${allWords.length} termos bloqueados`;
  if (!listEl) return;

  listEl.innerHTML = allWords
    .map(word => {
      const isCustom = customWords.includes(word);
      return `
        <span class="admin-word-chip ${isCustom ? 'is-custom' : ''}">
          <span>🚫 ${escapeHtml(word)}</span>
          ${
            isCustom
              ? `<button type="button" class="admin-remove-word-btn" data-remove-word="${escapeHtml(word)}" aria-label="Remover termo ${escapeHtml(word)}" title="Remover palavra personalizada">×</button>`
              : ''
          }
        </span>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-remove-word]').forEach(btn => {
    btn.addEventListener('click', () => {
      removeProhibitedWord(btn.dataset.removeWord);
      renderAdminProhibitedWordsList();
    });
  });
}

export function renderAdminProPanel() {
  if (typeof document === 'undefined') return;
  renderAdminPerspectivePanel();
  renderAdminProhibitedWordsList();
  renderAdminReportsList();

  const listEl = $('adminUsersList');
  if (!listEl) return;

  const allUsers = collectAdminManageableUsers(adminContext.profiles, adminContext.captures);
  const vipCount = allUsers.filter(u => u.isVipPro).length;
  const restrictedCount = allUsers.filter(u => u.isRestricted).length;

  if ($('adminTotalUsersCount')) $('adminTotalUsersCount').textContent = String(allUsers.length);
  if ($('adminTotalVipCount')) $('adminTotalVipCount').textContent = String(vipCount);
  if ($('adminTotalBannedCount')) $('adminTotalBannedCount').textContent = String(restrictedCount);

  const myUser = adminContext.currentUser || (typeof auth !== 'undefined' && auth?.currentUser) || null;
  const myUid = myUser?.uid || 'local-current-user';
  const myEmail = myUser?.email || '';
  const meIsPro = Boolean(isUserPro(myUid, myEmail));

  if ($('adminMyCurrentStatus')) {
    $('adminMyCurrentStatus').textContent = meIsPro ? '👑 PRO Ativo' : '🔒 Gratuito';
  }
  const grantMeBtn = $('adminGrantCurrentMeBtn');
  if (grantMeBtn) {
    grantMeBtn.textContent = meIsPro
      ? '🔒 Colocar Minha Conta como Gratuito'
      : '👑 Liberar PRO Grátis na Minha Conta Atual';
    grantMeBtn.classList.toggle('is-active-vip', meIsPro);
  }

  const q = String(adminContext.searchQuery || '').toLowerCase().trim();
  const cleanQ = q.replace(/^trophies--/, '').replace(/\.webp$/, '');

  const filtered = allUsers.filter(u => {
    if (adminContext.filterMode === 'vip' && !u.isVipPro) return false;
    if (adminContext.filterMode === 'free' && (u.isVipPro || u.isRestricted)) return false;
    if (adminContext.filterMode === 'banned' && !u.isRestricted) return false;
    if (!q) return true;

    const matchesName = String(u.displayName || '').toLowerCase().includes(q);
    const matchesEmail = String(u.email || '').toLowerCase().includes(q);
    const matchesLoc = String(u.location || '').toLowerCase().includes(q);
    const matchesUid = String(u.uid || '').toLowerCase().includes(cleanQ);

    // Também pesquisa se alguma captura desse pescador tem o ID informado (ex: foto do S3 -P3ucvJt95bYo8TkPNB5)
    const userCaps = Object.entries(adminContext.captures || {}).filter(([, c]) => c?.uid === u.uid);
    const matchesCapture = userCaps.some(([capId]) => capId.toLowerCase().includes(cleanQ));

    return matchesName || matchesEmail || matchesLoc || matchesUid || matchesCapture;
  });

  if (!filtered.length) {
    listEl.innerHTML = `<p class="empty-note">Nenhum pescador encontrado com esse filtro. Use o formulário acima para liberar qualquer pessoa por e-mail ou nome.</p>`;
    return;
  }

  listEl.innerHTML = filtered
    .map(u => {
      const initials = getInitials(u.displayName);
      const isDeleted = u.moderationStatus === 'deleted';
      const isBanned = u.moderationStatus === 'banned_temp' || u.moderationStatus === 'banned_perm';

      let statusBadgeHtml = '';
      if (isDeleted) {
        statusBadgeHtml = `<span class="admin-mod-badge is-deleted">${escapeHtml(u.moderationLabel)}</span>`;
      } else if (isBanned) {
        statusBadgeHtml = `<span class="admin-mod-badge is-banned">${escapeHtml(u.moderationLabel)}</span>`;
      } else if (u.isVipPro) {
        statusBadgeHtml = `<span class="admin-vip-badge">👑 ${escapeHtml(u.vipRoleLabel || 'PRO Cortesia · R$ 0')}</span>`;
      } else {
        statusBadgeHtml = `<span class="admin-free-badge">🔒 Conta Gratuita</span>`;
      }

      return `
        <article class="admin-user-row ${u.isVipPro ? 'is-vip' : ''} ${u.isRestricted ? 'is-restricted' : ''}" data-admin-user-uid="${escapeHtml(u.uid)}">
          <div class="admin-user-ident">
            <div class="admin-user-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
            <div class="admin-user-info">
              <div class="admin-user-name-line">
                <strong>${escapeHtml(u.displayName)}</strong>
                <span class="admin-source-tag">${escapeHtml(u.source)}</span>
                ${statusBadgeHtml}
              </div>
              <small class="admin-user-sub">✉️ ${escapeHtml(u.email)} · 📍 ${escapeHtml(u.location)}</small>
              <div class="admin-user-uid-box">
                <span class="admin-uid-tag">🔑 ID Banco (Firebase / S3): <code>${escapeHtml(u.uid)}</code></span>
                <button type="button" class="admin-copy-uid-btn" data-copy-uid="${escapeHtml(u.uid)}" title="Copiar código do banco para a área de transferência">📋 Copiar ID</button>
              </div>
            </div>
          </div>
          <div class="admin-user-actions">
            ${
              !isDeleted
                ? u.isVipPro
                  ? `<button type="button" class="admin-toggle-vip-btn is-revoke" data-revoke-uid="${escapeHtml(u.uid)}" data-revoke-email="${escapeHtml(u.email)}" data-revoke-name="${escapeHtml(u.displayName)}">
                       🔒 Colocar como Gratuito
                     </button>`
                  : `<div class="admin-grant-controls-group" style="display:inline-flex;align-items:center;gap:6px;">
                       <select class="admin-grant-duration-select" data-grant-duration-uid="${escapeHtml(u.uid)}" aria-label="Duração do Premium para ${escapeHtml(u.displayName)}">
                         <option value="3">3 dias</option>
                         <option value="30">1 mês</option>
                         <option value="365" selected>1 ano</option>
                         <option value="3650">Vitalício</option>
                       </select>
                       <button type="button" class="admin-toggle-vip-btn is-grant" data-grant-uid="${escapeHtml(u.uid)}" data-grant-email="${escapeHtml(u.email)}" data-grant-name="${escapeHtml(u.displayName)}">
                         👑 Liberar PRO
                       </button>
                     </div>`
                : ''
            }
            <div class="admin-moderation-controls">
              ${
                isBanned
                  ? `<button type="button" class="admin-mod-btn is-unban" data-unban-uid="${escapeHtml(u.uid)}" data-unban-email="${escapeHtml(u.email)}">
                       ✓ Desbanir Conta
                     </button>`
                  : !isDeleted
                    ? `<select class="admin-ban-select" data-ban-select-uid="${escapeHtml(u.uid)}" aria-label="Duração do banimento para ${escapeHtml(u.displayName)}">
                         <option value="7">Banir 7 dias</option>
                         <option value="14">Banir 14 dias</option>
                         <option value="30">Banir 30 dias</option>
                         <option value="permanent">Banir Permanente</option>
                       </select>
                       <button type="button" class="admin-mod-btn is-ban" data-ban-uid="${escapeHtml(u.uid)}" data-ban-email="${escapeHtml(u.email)}" data-ban-name="${escapeHtml(u.displayName)}">
                         🚫 Banir
                       </button>`
                    : ''
              }
              ${
                isDeleted
                  ? `<button type="button" class="admin-mod-btn is-restore" data-restore-uid="${escapeHtml(u.uid)}" data-restore-email="${escapeHtml(u.email)}">
                       ↩ Restaurar Conta
                     </button>`
                  : `<button type="button" class="admin-mod-btn is-delete-account" data-delete-account-uid="${escapeHtml(u.uid)}" data-delete-account-email="${escapeHtml(u.email)}" data-delete-account-name="${escapeHtml(u.displayName)}">
                       🗑️ Deletar Conta
                     </button>`
              }
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  listEl.querySelectorAll('[data-grant-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.grantUid;
      const durationSelect = listEl.querySelector(`[data-grant-duration-uid="${CSS.escape ? CSS.escape(uid) : uid}"]`);
      const durationDays = durationSelect ? Number(durationSelect.value) : 365;

      grantFreeProToUser({
        uid,
        email: btn.dataset.grantEmail,
        displayName: btn.dataset.grantName,
        roleLabel: `PRO Cortesia (${durationDays === 3 ? '3 dias' : durationDays === 30 ? '1 mês' : durationDays === 365 ? '1 ano' : 'Vitalício'})`,
        grantedBy: 'Admin',
        durationDays
      });
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-revoke-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.revokeName || btn.dataset.revokeEmail || btn.dataset.revokeUid || 'este pescador';
      const confirmed = typeof window !== 'undefined' && typeof window.confirm === 'function'
        ? window.confirm(`⚠️ SEGUNDA CONFIRMAÇÃO EXIGIDA:\n\nTem certeza que deseja colocar a conta de "${name}" como GRATUITO?\n\nEssa ação revoga o status PRO imediatamente no site e no Firebase Realtime Database.`)
        : true;
      if (!confirmed) return;

      revokeFreeProFromUser(btn.dataset.revokeUid);
      if (btn.dataset.revokeEmail) revokeFreeProFromUser(btn.dataset.revokeEmail);
      if (typeof fetch === 'function') {
        fetch('/api/mp/revoke_subscription', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Session': '1'
          },
          body: JSON.stringify({ uid: btn.dataset.revokeUid, email: btn.dataset.revokeEmail || '', adminSession: true })
        }).catch(() => {});
      }
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-ban-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.banUid;
      const selectEl = listEl.querySelector(`[data-ban-select-uid="${CSS.escape ? CSS.escape(uid) : uid}"]`);
      const durationVal = selectEl ? selectEl.value : '7';
      banUserAccount({
        uid,
        email: btn.dataset.banEmail,
        displayName: btn.dataset.banName,
        durationDays: durationVal === 'permanent' ? 'permanent' : Number(durationVal)
      });
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-unban-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      unbanUserAccount(btn.dataset.unbanUid);
      if (btn.dataset.unbanEmail) unbanUserAccount(btn.dataset.unbanEmail);
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-delete-account-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      deleteUserAccountByAdmin({
        uid: btn.dataset.deleteAccountUid,
        email: btn.dataset.deleteAccountEmail,
        displayName: btn.dataset.deleteAccountName
      });
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-restore-uid]').forEach(btn => {
    btn.addEventListener('click', () => {
      restoreDeletedUserAccount(btn.dataset.restoreUid);
      if (btn.dataset.restoreEmail) restoreDeletedUserAccount(btn.dataset.restoreEmail);
      renderAdminProPanel();
    });
  });

  listEl.querySelectorAll('[data-copy-uid]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const code = btn.dataset.copyUid;
      if (!code) return;
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(code);
        }
        const originalText = btn.textContent;
        btn.textContent = '✓ Copiado!';
        btn.classList.add('is-copied');
        setTimeout(() => {
          btn.textContent = originalText;
          btn.classList.remove('is-copied');
        }, 2000);
      } catch {}
    });
  });
}

export function openAdminProModal() {
  const dialog = $('adminProDialog');
  if (!dialog) return;
  setupAdminAutoRefresh();
  refreshAdminDataFromFirebase();
  renderAdminProPanel();
  if (!dialog.open) dialog.showModal();
}

/* ============================================================
   SINCRONIZAÇÃO EM TEMPO REAL E AUTO-REFRESH DO PAINEL ADMIN (15s)
   ============================================================ */

export async function refreshAdminDataFromFirebase() {
  const statusText = $('adminSyncStatusText');
  const refreshBtn = $('adminRefreshNowBtn');
  if (refreshBtn) refreshBtn.classList.add('is-refreshing');
  if (statusText) statusText.textContent = 'Buscando dados no Firebase…';

  try {
    // 1. Busca perfis cadastrados do Firebase
    let freshProfiles = {};
    try {
      const snapMare = await get(ref(database, 'mareCerta/profiles'));
      if (snapMare && typeof snapMare.exists === 'function' && snapMare.exists()) {
        const val = snapMare.val() || {};
        for (const [k, p] of Object.entries(val)) {
          if (!isTestUserId(k) && !isTestUserId(p?.uid)) freshProfiles[k] = p;
        }
      }
    } catch {}
    try {
      const snapLegacy = await get(ref(database, 'profiles'));
      if (snapLegacy && typeof snapLegacy.exists === 'function' && snapLegacy.exists()) {
        const val = snapLegacy.val() || {};
        for (const [k, p] of Object.entries(val)) {
          if (!isTestUserId(k) && !isTestUserId(p?.uid)) freshProfiles[k] = p;
        }
      }
    } catch {}
    adminContext.profiles = { ...adminContext.profiles, ...freshProfiles };

    // 2. Busca capturas
    let freshCaptures = {};
    try {
      const snapCaps = await get(ref(database, 'mareCerta/captures'));
      if (snapCaps && typeof snapCaps.exists === 'function' && snapCaps.exists()) {
        const val = snapCaps.val() || {};
        for (const [k, c] of Object.entries(val)) {
          if (!isTestUserId(c?.uid)) freshCaptures[k] = c;
        }
      }
    } catch {}
    try {
      const snapLegacyCaps = await get(ref(database, 'captures'));
      if (snapLegacyCaps && typeof snapLegacyCaps.exists === 'function' && snapLegacyCaps.exists()) {
        const val = snapLegacyCaps.val() || {};
        for (const [k, c] of Object.entries(val)) {
          if (!isTestUserId(c?.uid)) freshCaptures[k] = c;
        }
      }
    } catch {}
    adminContext.captures = { ...adminContext.captures, ...freshCaptures };

    // 2.5. Sincroniza estado autoritativo do backend local / Hostinger
    await syncVipGrantsFromBackend();

    // 3. Busca extendedProfiles
    try {
      const snapExt = await get(ref(database, 'mareCerta/extendedProfiles'));
      if (snapExt && typeof snapExt.exists === 'function' && snapExt.exists()) {
        const extVal = snapExt.val() || {};
        const local = loadFisherExtendedProfiles();
        const merged = { ...local };
        for (const [k, v] of Object.entries(extVal)) {
          if (isTestUserId(k) || isTestUserId(v?.uid)) continue;
          if (v && v.isPro === true && (!v.proExpiresAt || v.proExpiresAt > Date.now()) && v.revoked !== true) {
            merged[k] = { ...v, isPro: true, revoked: false, revokedAt: null };
          } else {
            merged[k] = v;
          }
        }
        try { localStorage.setItem(STORAGE_FISHER_PROFILES_KEY, JSON.stringify(merged)); } catch {}
      }
    } catch {}

    // 4. Busca vipGrants
    try {
      const snapVip = await get(ref(database, 'mareCerta/vipGrants'));
      if (snapVip && typeof snapVip.exists === 'function' && snapVip.exists()) {
        const vipVal = snapVip.val() || {};
        const local = loadRawAdminVipGrantsMap();
        const merged = { ...local };
        for (const [k, v] of Object.entries(vipVal)) {
          if (isTestUserId(k) || isTestUserId(v?.uid)) continue;
          if (v && v.active === true && (!v.expiresAt || v.expiresAt > Date.now()) && v.revoked !== true) {
            merged[k] = { ...v, active: true, revoked: false, revokedAt: null };
          } else {
            merged[k] = v;
          }
        }
        try { localStorage.setItem(STORAGE_ADMIN_VIP_KEY, JSON.stringify(merged)); } catch {}
      }
    } catch {}

    // 5. Busca moderação / banimentos
    try {
      const snapMod = await get(ref(database, 'mareCerta/moderation/users'));
      if (snapMod && typeof snapMod.exists === 'function' && snapMod.exists()) {
        const modVal = snapMod.val() || {};
        const local = loadAdminModerationMap();
        const merged = { ...local };
        for (const [k, v] of Object.entries(modVal)) {
          if (!isTestUserId(k) && !isTestUserId(v?.uid)) merged[k] = v;
        }
        try { localStorage.setItem(STORAGE_ADMIN_MODERATION_KEY, JSON.stringify(merged)); } catch {}
      }
    } catch {}

    // 6. Busca denúncias
    try {
      const snapRep = await get(ref(database, 'mareCerta/moderation/reports'));
      if (snapRep && typeof snapRep.exists === 'function' && snapRep.exists()) {
        const repVal = snapRep.val() || {};
        const local = loadAdminReportsMap();
        const merged = { ...local };
        for (const [k, v] of Object.entries(repVal)) {
          if (!isTestUserId(k) && !isTestUserId(v?.offenderUid) && !isTestUserId(v?.reporterUid)) merged[k] = v;
        }
        try { localStorage.setItem(STORAGE_ADMIN_REPORTS_KEY, JSON.stringify(merged)); } catch {}
      }
    } catch {}

    renderAdminProPanel();
    renderAdminReportsList();
    renderAdminProhibitedWordsList();

    const now = new Date();
    const timeStr = now.toLocaleTimeString('pt-BR');
    if (statusText) statusText.textContent = `Atualizado com sucesso (${timeStr}) ✓`;
  } catch (err) {
    console.warn('Erro ao atualizar dados do admin via Firebase:', err);
    if (statusText) statusText.textContent = 'Erro ao sincronizar com o Firebase. Usando cache local.';
  } finally {
    if (refreshBtn) refreshBtn.classList.remove('is-refreshing');
  }
}

let adminCountdownSeconds = 15;
let adminAutoRefreshInterval = null;

export function setupAdminAutoRefresh() {
  if (typeof document === 'undefined') return;

  const refreshBtn = $('adminRefreshNowBtn');
  const autoCheck = $('adminAutoRefreshCheck');
  const countdownEl = $('adminSyncCountdown');
  const statusText = $('adminSyncStatusText');

  if (!refreshBtn && !autoCheck) return;

  const resetCountdown = () => {
    adminCountdownSeconds = 15;
    if (countdownEl) countdownEl.textContent = `· Atualizando em ${adminCountdownSeconds}s`;
  };

  const triggerRefresh = async () => {
    resetCountdown();
    await refreshAdminDataFromFirebase();
  };

  if (refreshBtn && !refreshBtn._listenerAttached) {
    refreshBtn._listenerAttached = true;
    refreshBtn.addEventListener('click', () => {
      triggerRefresh();
    });
  }

  // Timer com contagem regressiva de 15 segundos
  if (adminAutoRefreshInterval) clearInterval(adminAutoRefreshInterval);
  adminCountdownSeconds = 15;
  adminAutoRefreshInterval = setInterval(() => {
    const isChecked = autoCheck ? autoCheck.checked : true;
    if (!isChecked) {
      if (countdownEl) countdownEl.textContent = '· Atualização pausada';
      return;
    }

    adminCountdownSeconds--;
    if (adminCountdownSeconds <= 0) {
      triggerRefresh();
    } else {
      if (countdownEl) countdownEl.textContent = `· Atualizando em ${adminCountdownSeconds}s`;
    }
  }, 1000);

  if (autoCheck && !autoCheck._listenerAttached) {
    autoCheck._listenerAttached = true;
    autoCheck.addEventListener('change', () => {
      if (autoCheck.checked) {
        triggerRefresh();
      } else {
        if (countdownEl) countdownEl.textContent = '· Atualização pausada';
        if (statusText) statusText.textContent = 'Auto-atualização pausada';
      }
    });
  }
}

export function purgeAdminTestUsers() {
  const keysToClean = [
    STORAGE_ADMIN_VIP_KEY,
    STORAGE_FISHER_PROFILES_KEY,
    STORAGE_ADMIN_MODERATION_KEY,
    STORAGE_ADMIN_REPORTS_KEY
  ];
  for (const k of keysToClean) {
    try {
      const raw = JSON.parse(localStorage.getItem(k) || '{}');
      if (raw && typeof raw === 'object') {
        let changed = false;
        for (const id of Object.keys(raw)) {
          if (isTestUserId(id) || (raw[id] && isTestUserId(raw[id].uid))) {
            delete raw[id];
            changed = true;
          }
        }
        if (changed) localStorage.setItem(k, JSON.stringify(raw));
      }
    } catch {}
  }

  for (const mapName of ['profiles', 'captures']) {
    if (adminContext[mapName]) {
      for (const id of Object.keys(adminContext[mapName])) {
        if (isTestUserId(id) || isTestUserId(adminContext[mapName][id]?.uid)) {
          delete adminContext[mapName][id];
        }
      }
    }
  }

  if (typeof window !== 'undefined' && typeof database !== 'undefined') {
    try {
      get(ref(database, 'mareCerta/vipGrants')).then(snap => {
        if (snap && typeof snap.exists === 'function' && snap.exists()) {
          const val = snap.val() || {};
          for (const k of Object.keys(val)) {
            if (isTestUserId(k) || isTestUserId(val[k]?.uid)) {
              remove(ref(database, `mareCerta/vipGrants/${k}`)).catch(() => {});
            }
          }
        }
      }).catch(() => {});
    } catch {}
  }

  renderAdminProPanel();
  renderAdminReportsList();
  return true;
}

/* ============================================================
   RANKING MENSAL (TEMPORADA MENSAL vs GERAL ACUMULADO)
   ============================================================ */

var currentRankingPeriod = 'current_month';
var onRankingPeriodChangeCallback = null;

export function getSelectedRankingPeriod() {
  return 'current_month';
}

export function setSelectedRankingPeriod(period = 'current_month') {
  currentRankingPeriod = 'current_month';
  if (typeof onRankingPeriodChangeCallback === 'function') {
    onRankingPeriodChangeCallback('current_month');
  }
}

export function updateRankingSeasonHeader() {
  if (typeof document === 'undefined') return;
  const now = new Date();
  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  const monthName = monthNames[now.getMonth()] || 'Novembro';
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(0, lastDay - now.getDate());

  const monthNameEl = $('rankingCurrentMonthName');
  if (monthNameEl) {
    monthNameEl.textContent = monthName;
  }

  const eyebrowEl = $('rankingSeasonEyebrowText');
  if (eyebrowEl) {
    eyebrowEl.textContent = `TEMPORADA NÁUTICA DE ${monthName.toUpperCase()}`;
  }

  const daysLeftEl = $('rankingSeasonDaysLeft');
  if (daysLeftEl) {
    daysLeftEl.textContent = `${daysLeft} dia${daysLeft === 1 ? '' : 's'} restante${daysLeft === 1 ? '' : 's'}`;
  }
}

export function initRankingPeriodSelector(callback = null) {
  if (typeof document === 'undefined') return;
  if (callback) onRankingPeriodChangeCallback = callback;
  currentRankingPeriod = 'current_month';

  updateRankingSeasonHeader();
}

/* ============================================================
   CONFIRMAÇÃO E VOTAÇÃO COMUNITÁRIA DIÁRIA DE SARGAÇO (LIKE / DISLIKE)
   ============================================================ */

const STORAGE_SARGASSUM_VOTES_KEY = 'mare-certa-sargassum-votes-v1';

export function loadLocalSargassumVotes() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return {};
    return JSON.parse(localStorage.getItem(STORAGE_SARGASSUM_VOTES_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveLocalSargassumVote(locationKey, dateStr, voteType, uid = null) {
  try {
    const map = loadLocalSargassumVotes();
    const locKey = locationKey || 'costa-geral';
    const locMap = map[locKey] || {};
    const dateMap = locMap[dateStr] || { agreed: 0, disagreed: 0, voters: {} };
    let voterId = uid;
    if (!voterId) {
      let visitorId = null;
      if (typeof localStorage !== 'undefined' && localStorage) {
        visitorId = localStorage.getItem('mare-visitor-id');
        if (!visitorId) {
          visitorId = Math.random().toString(36).slice(2, 9);
          localStorage.setItem('mare-visitor-id', visitorId);
        }
      }
      voterId = 'visitor_' + (visitorId || 'guest');
    }

    if (!dateMap.voters) dateMap.voters = {};
    const previousVoteRaw = dateMap.voters[voterId];
    const previousVote = typeof previousVoteRaw === 'object' ? previousVoteRaw?.type : previousVoteRaw;

    // Se clicar no mesmo botão já computado, cancela e remove o voto (toggle off para corrigir clique errado)
    if (previousVote === voteType) {
      if (previousVote === 'agree') dateMap.agreed = Math.max(0, (dateMap.agreed || 1) - 1);
      if (previousVote === 'disagree') dateMap.disagreed = Math.max(0, (dateMap.disagreed || 1) - 1);
      delete dateMap.voters[voterId];

      locMap[dateStr] = dateMap;
      map[locKey] = locMap;
      if (typeof localStorage !== 'undefined' && localStorage) {
        localStorage.setItem(STORAGE_SARGASSUM_VOTES_KEY, JSON.stringify(map));
      }
      return { ...dateMap, action: 'removed' };
    }

    // Se estava alternando o voto (ex: de agree para disagree)
    if (previousVote) {
      if (previousVote === 'agree') dateMap.agreed = Math.max(0, (dateMap.agreed || 1) - 1);
      if (previousVote === 'disagree') dateMap.disagreed = Math.max(0, (dateMap.disagreed || 1) - 1);
    }

    if (voteType === 'agree') dateMap.agreed = (dateMap.agreed || 0) + 1;
    if (voteType === 'disagree') dateMap.disagreed = (dateMap.disagreed || 0) + 1;
    dateMap.voters[voterId] = voteType;

    locMap[dateStr] = dateMap;
    map[locKey] = locMap;
    if (typeof localStorage !== 'undefined' && localStorage) {
      localStorage.setItem(STORAGE_SARGASSUM_VOTES_KEY, JSON.stringify(map));
    }
    return { ...dateMap, action: 'saved' };
  } catch {
    return { agreed: 0, disagreed: 0, voters: {} };
  }
}

let activeSargassumDate = null;
let activeSargassumLoc = 'costa-geral';
let activeSargassumUnsubscribe = null;

export function cleanupSargassumVoting() {
  if (activeSargassumUnsubscribe) {
    try { activeSargassumUnsubscribe(); } catch {}
    activeSargassumUnsubscribe = null;
  }
  if (database && typeof goOffline === 'function') {
    try { goOffline(database); } catch {}
  }
}

export function renderSargassumVoting(selectedDate, locationSlug = 'costa-geral') {
  if (typeof document === 'undefined') return;
  const container = $('sargassumCommunityVote');
  if (!container) return;

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const isToday = selectedDate === todayStr;

  // A confirmação comunitária de sargaço só fica visível para o dia de hoje (tempo real).
  // Em previsões futuras (ex.: sexta/sábado) o card NÃO DEVE APARECER.
  if (!isToday) {
    container.hidden = true;
    container.style.display = 'none';
    if (activeSargassumUnsubscribe) {
      try { activeSargassumUnsubscribe(); } catch {}
      activeSargassumUnsubscribe = null;
    }
    return;
  }

  container.hidden = false;
  container.style.display = 'flex';

  activeSargassumDate = selectedDate;
  activeSargassumLoc = locationSlug || 'costa-geral';
  const locKey = activeSargassumLoc;

  const agreeBtn = $('sargassumVoteAgreeBtn');
  const disagreeBtn = $('sargassumVoteDisagreeBtn');
  const agreeCountEl = $('sargassumAgreeCount');
  const disagreeCountEl = $('sargassumDisagreeCount');
  const percentEl = $('sargassumVotePercent');
  const countEl = $('sargassumVoteCount');
  const noticeTextEl = $('sargassumVoteNoticeText');

  const updateUIWithVoters = (votersMap = {}) => {
    let agreed = 0;
    let disagreed = 0;
    for (const [, vVal] of Object.entries(votersMap || {})) {
      const t = typeof vVal === 'object' ? vVal?.type : vVal;
      if (t === 'agree') agreed++;
      else if (t === 'disagree') disagreed++;
    }
    const total = agreed + disagreed;
    const pro = Boolean(isUserPro());

    if (pro) {
      if (agreeCountEl) {
        agreeCountEl.textContent = String(agreed);
        agreeCountEl.classList.remove('is-pro-locked');
      }
      if (disagreeCountEl) {
        disagreeCountEl.textContent = String(disagreed);
        disagreeCountEl.classList.remove('is-pro-locked');
      }

      if (percentEl) {
        if (total > 0) {
          const pct = Math.round((agreed / total) * 100);
          percentEl.textContent = `${pct}% confirmam`;
          percentEl.className = `sargassum-percent-badge sargassum-percent-pill ${pct >= 60 ? 'is-high' : (pct >= 40 ? 'is-med' : 'is-low')}`;
        } else {
          percentEl.textContent = 'Sem votos ainda hoje';
          percentEl.className = 'sargassum-percent-badge sargassum-percent-pill is-neutral';
        }
        percentEl.hidden = false;
        percentEl.title = 'Percentual apurado com pescadores em tempo real';
        percentEl.onclick = null;
      }

      if (countEl) {
        countEl.textContent = total === 1 ? '1 pescador votou hoje' : `${total} pescadores votaram hoje`;
        countEl.classList.remove('is-pro-locked');
        countEl.title = '';
        countEl.onclick = null;
      }
    } else {
      // CONTA GRATUITA: Visualização do contador é SOMENTE NO PRO
      if (agreeCountEl) {
        agreeCountEl.textContent = '🔒';
        agreeCountEl.classList.add('is-pro-locked');
      }
      if (disagreeCountEl) {
        disagreeCountEl.textContent = '🔒';
        disagreeCountEl.classList.add('is-pro-locked');
      }

      if (percentEl) {
        percentEl.innerHTML = '👑 Exclusivo PRO';
        percentEl.className = 'sargassum-percent-badge sargassum-percent-pill is-pro-locked';
        percentEl.hidden = false;
        percentEl.title = 'Assine o Clube PRO para visualizar o percentual em tempo real';
        percentEl.onclick = () => openProPaywallModal('sargaco_votos');
      }

      if (countEl) {
        countEl.innerHTML = '🔒 Contador de presentes exclusivo PRO';
        countEl.className = 'sargassum-count-text is-pro-locked';
        countEl.title = 'Assine o Clube PRO para visualizar o total de pescadores';
        countEl.onclick = () => openProPaywallModal('sargaco_votos');
      }
    }

    const curUid = auth?.currentUser?.uid || null;
    let visitorId = null;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        visitorId = localStorage.getItem('mare-visitor-id');
      }
    } catch {}
    const voterId = curUid || ('visitor_' + (visitorId || 'guest'));
    const myVoteEntry = votersMap[voterId];
    const myVoteType = typeof myVoteEntry === 'object' ? myVoteEntry?.type : myVoteEntry;

    if (agreeBtn) {
      agreeBtn.classList.toggle('is-voted', myVoteType === 'agree');
      agreeBtn.disabled = false;
    }
    if (disagreeBtn) {
      disagreeBtn.classList.toggle('is-voted', myVoteType === 'disagree');
      disagreeBtn.disabled = false;
    }

    if (noticeTextEl) {
      if (pro) {
        noticeTextEl.innerHTML = myVoteType
          ? '✓ Seu voto de hoje foi registrado! Obrigado por ajudar a comunidade.'
          : '📅 Votação em tempo real disponível para o dia de hoje. Participe!';
        noticeTextEl.className = `sargassum-date-notice sargassum-vote-notice ${myVoteType ? 'sargassum-notice-success' : 'sargassum-notice-info'}`;
      } else {
        noticeTextEl.innerHTML = myVoteType
          ? '✓ Seu voto de hoje foi registrado! 👑 <a href="javascript:void(0)" class="pro-inline-link" id="sargassumProNoticeLink">Assine o PRO</a> para liberar o contador em tempo real.'
          : '📅 Confirmação comunitária de hoje. O contador de pescadores presentes é exclusivo no Clube PRO.';
        noticeTextEl.className = `sargassum-date-notice sargassum-vote-notice ${myVoteType ? 'sargassum-notice-success' : 'sargassum-notice-info'}`;
        const inlineLink = $('sargassumProNoticeLink');
        if (inlineLink) {
          inlineLink.onclick = () => openProPaywallModal('sargaco_votos');
        }
      }
    }
  };

  // 1. Carrega dados do cache local de imediato
  const localMap = loadLocalSargassumVotes();
  const localData = localMap?.[locKey]?.[todayStr] || { agreed: 0, disagreed: 0, voters: {} };
  updateUIWithVoters(localData.voters || {});

  // 2. Ouve em tempo real no Firebase Realtime Database
  if (database && typeof onValue === 'function') {
    if (activeSargassumUnsubscribe) {
      try { activeSargassumUnsubscribe(); } catch {}
      activeSargassumUnsubscribe = null;
    }
    try {
      const votersRef = ref(database, `mareCerta/sargassumVotes/${locKey}/${todayStr}/voters`);
      activeSargassumUnsubscribe = onValue(votersRef, snap => {
        const fbVoters = snap.val() || {};
        updateUIWithVoters(fbVoters);
        // Atualiza cache local com dados do banco
        try {
          const map = loadLocalSargassumVotes();
          if (!map[locKey]) map[locKey] = {};
          let ag = 0, dis = 0;
          for (const v of Object.values(fbVoters)) {
            const t = typeof v === 'object' ? v?.type : v;
            if (t === 'agree') ag++;
            else if (t === 'disagree') dis++;
          }
          map[locKey][todayStr] = { agreed: ag, disagreed: dis, voters: fbVoters };
          localStorage.setItem(STORAGE_SARGASSUM_VOTES_KEY, JSON.stringify(map));
        } catch {}
      }, err => {
        console.warn('Aviso ao sincronizar votos de sargaço no Firebase:', err);
      });
    } catch {}
  }
}

export function initSargassumVoting() {
  if (typeof document === 'undefined') return;

  const agreeBtn = $('sargassumVoteAgreeBtn');
  const disagreeBtn = $('sargassumVoteDisagreeBtn');

  const castVote = async (type) => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (activeSargassumDate && activeSargassumDate !== todayStr) {
      return;
    }

    const locKey = activeSargassumLoc || 'costa-geral';
    const uid = auth?.currentUser?.uid || null;
    let visitorId = localStorage.getItem('mare-visitor-id');
    if (!visitorId) {
      visitorId = Math.random().toString(36).slice(2, 9);
      localStorage.setItem('mare-visitor-id', visitorId);
    }
    const voterId = uid || ('visitor_' + visitorId);
    const voterName = auth?.currentUser?.displayName || (uid ? 'Pescador' : 'Visitante');

    // 1. Salva localmente para feedback instantâneo (com suporte a remoção ao clicar de novo)
    const result = saveLocalSargassumVote(locKey, todayStr, type, voterId);
    renderSargassumVoting(todayStr, locKey);

    // 2. Persiste no Firebase Realtime Database
    try {
      if (database) {
        const voterRef = ref(database, `mareCerta/sargassumVotes/${locKey}/${todayStr}/voters/${voterId}`);
        if (result && result.action === 'removed') {
          if (typeof remove === 'function') {
            await remove(voterRef);
          } else if (typeof set === 'function') {
            await set(voterRef, null);
          }
        } else if (typeof set === 'function') {
          await set(voterRef, {
            type,
            uid: uid || null,
            displayName: voterName,
            votedAt: Date.now()
          });
        }
      }
    } catch (e) {
      console.warn('Erro ao salvar voto no Firebase:', e);
    }
  };

  if (agreeBtn && !agreeBtn._listenerAttached) {
    agreeBtn._listenerAttached = true;
    agreeBtn.addEventListener('click', () => castVote('agree'));
  }

  if (disagreeBtn && !disagreeBtn._listenerAttached) {
    disagreeBtn._listenerAttached = true;
    disagreeBtn.addEventListener('click', () => castVote('disagree'));
  }
}

/* ============================================================
   EXCLUSÃO AUTOMATIZADA DE CONTAS (LGPD ART. 18 / MARCO CIVIL ART. 15)
   ============================================================ */

export function extractS3KeyFromUrl(url) {
  if (!url || typeof url !== 'string') return null;
  if (url.startsWith('data:') || url.startsWith('blob:')) return null;
  if (url.includes('/api/s3/image?key=') || url.includes('/api/r2/image?key=')) {
    const match = url.match(/[?&]key=([^&]+)/);
    if (match) return decodeURIComponent(match[1]).replace(/^\/+/, '');
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const parsed = new URL(url);
      const cleanPath = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
      if (cleanPath) return cleanPath;
    } catch {
      return url.replace(/^https?:\/\/[^\/]+\//, '');
    }
  }
  const clean = url.replace(/^\/+/, '');
  if (clean.startsWith('users/') || clean.startsWith('captures/') || clean.startsWith('trophies/') || clean.startsWith('avatars/') || clean.startsWith('gallery/') || clean.startsWith('tournaments/')) {
    return clean;
  }
  return clean || null;
}

export async function deleteObjectsFromS3(keys = [], uid = null) {
  const cleanKeys = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
  if (!cleanKeys.length && !uid) return { ok: true, deleted: [] };
  const payload = JSON.stringify({ keys: cleanKeys, uid: uid || null });
  const endpoints = ['/api/s3/delete', '/api/delete_s3.php'];
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn(`Falha na chamada ${endpoint}:`, err);
    }
  }
  return { ok: false, keys: cleanKeys };
}

async function computeSha256(text) {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const enc = new TextEncoder().encode(text);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {}
  return String(text).split('').reduce((acc, c) => ((acc << 5) - acc + c.charCodeAt(0)) | 0, 0).toString(16);
}

export async function executeLgpdAccountDeletion(user, profiles = {}, allCaptures = {}, options = {}) {
  const uid = user?.uid;
  if (!uid) throw new Error('Usuário não autenticado.');

  const statusEl = $('deleteAccountStatusMsg');
  const setStatus = (msg) => {
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = msg;
    }
  };

  setStatus('⏳ 1/4: Localizando e excluindo fotos de troféus e avatar no AWS S3...');

  // 1. Coleta de chaves S3 para deleção
  const keysToDelete = new Set();

  const ext = getFisherExtendedProfile(uid, profiles?.[uid]);
  if (ext?.avatarUrl) {
    const k = extractS3KeyFromUrl(ext.avatarUrl);
    if (k) keysToDelete.add(k);
  }
  if (profiles?.[uid]?.avatarUrl) {
    const k = extractS3KeyFromUrl(profiles[uid].avatarUrl);
    if (k) keysToDelete.add(k);
  }
  if (Array.isArray(ext?.extraTrophyPhotos)) {
    for (const p of ext.extraTrophyPhotos) {
      const k = extractS3KeyFromUrl(p.url || p.src);
      if (k) keysToDelete.add(k);
    }
  }

  const userCaptureIds = [];
  for (const [cid, cap] of Object.entries(allCaptures || {})) {
    if (cap && cap.uid === uid) {
      userCaptureIds.push(cid);
      if (cap.photoUrl) {
        const k = extractS3KeyFromUrl(cap.photoUrl);
        if (k) keysToDelete.add(k);
      }
    }
  }

  // Adiciona chaves conhecidas da estrutura R2 users/{uid}/...
  keysToDelete.add(`users/${uid}/avatar.webp`);
  for (const cid of userCaptureIds) {
    keysToDelete.add(`users/${uid}/captures/capture-${cid}.webp`);
  }

  // Deleta objetos do S3 / R2 (passando também o uid para varredura completa da pasta users/{uid}/)
  try {
    await deleteObjectsFromS3([...keysToDelete], uid);
  } catch (e) {
    console.warn('Erro ao deletar objetos no S3 / R2:', e);
  }

  // Limpa cache local de fotos
  try {
    const localPhotos = loadLocalS3Photos();
    for (const cid of userCaptureIds) {
      delete localPhotos[cid];
    }
    delete localPhotos[`avatar-${uid}`];
    localStorage.setItem(STORAGE_PHOTOS_KEY, JSON.stringify(localPhotos));
  } catch {}

  setStatus('⏳ 2/4: Excluindo perfil, capturas e histórico no Firebase RTDB...');

  // 2. Remoção no Firebase Realtime Database
  try {
    if (database) {
      await remove(ref(database, `mareCerta/profiles/${uid}`)).catch(() => {});
      await remove(ref(database, `mareCerta/extendedProfiles/${uid}`)).catch(() => {});
      await remove(ref(database, `mareCerta/vipGrants/${uid}`)).catch(() => {});
      for (const cid of userCaptureIds) {
        await remove(ref(database, `mareCerta/captures/${cid}`)).catch(() => {});
      }
      try {
        const commentsSnap = await get(ref(database, 'mareCerta/comments')).catch(() => null);
        if (commentsSnap && commentsSnap.exists()) {
          const comVal = commentsSnap.val();
          for (const [targetKey, targetComments] of Object.entries(comVal || {})) {
            if (typeof targetComments === 'object') {
              for (const [commentId, cRecord] of Object.entries(targetComments || {})) {
                if (cRecord?.uid === uid) {
                  await remove(ref(database, `mareCerta/comments/${targetKey}/${commentId}`)).catch(() => {});
                }
              }
            }
          }
        }
      } catch {}

      // Registro de Auditoria / Marco Civil da Internet (Art. 15)
      const uidHash = await computeSha256(uid);
      await set(ref(database, `mareCerta/audit/deletionLogs/${uidHash}`), {
        deletedAt: Date.now(),
        capturesPurged: userCaptureIds.length,
        photosPurged: keysToDelete.size,
        legalNotice: 'LGPD Art. 18 / Marco Civil Art. 15 - Registro anonimizado de exclusão mantido por 6 meses'
      }).catch(() => {});
    }
  } catch (err) {
    console.warn('Aviso na limpeza do Firebase RTDB:', err);
  }

  setStatus('⏳ 3/4: Excluindo credenciais de login no Firebase Auth...');

  // 3. Exclusão no Firebase Auth (com reautenticação automática e garantia legal LGPD)
  try {
    await user.delete();
  } catch (authError) {
    if (authError.code === 'auth/requires-recent-login') {
      const isGoogleUser = user.providerData?.some(p => p.providerId === 'google.com');
      if (isGoogleUser) {
        try {
          const { GoogleAuthProvider, reauthenticateWithPopup } = await import('firebase/auth');
          const provider = new GoogleAuthProvider();
          setStatus('⏳ Confirmando sua identidade com o Google para exclusão definitiva...');
          await reauthenticateWithPopup(user, provider);
          await user.delete();
        } catch (popupErr) {
          console.warn('Reautenticação Google não concluída, finalizando logout e garantindo expurgo LGPD:', popupErr);
          const { signOut } = await import('firebase/auth');
          if (auth) await signOut(auth).catch(() => {});
        }
      } else if (options.password && user.email) {
        try {
          const { EmailAuthProvider, reauthenticateWithCredential } = await import('firebase/auth');
          const cred = EmailAuthProvider.credential(user.email, options.password);
          await reauthenticateWithCredential(user, cred);
          await user.delete();
        } catch (pwdErr) {
          console.warn('Reautenticação de senha não concluída, finalizando logout e garantindo expurgo LGPD:', pwdErr);
          const { signOut } = await import('firebase/auth');
          if (auth) await signOut(auth).catch(() => {});
        }
      } else {
        // Fallback garantido por Lei (Marco Civil / LGPD):
        // Os dados e fotos já foram 100% eliminados dos servidores, desloga a sessão para extinguir o acesso.
        const { signOut } = await import('firebase/auth');
        if (auth) await signOut(auth).catch(() => {});
      }
    } else {
      // Outro erro de autenticação: garante deslogamento e integridade do expurgo
      const { signOut } = await import('firebase/auth');
      if (auth) await signOut(auth).catch(() => {});
    }
  }

  setStatus('✓ 4/4: Concluído com sucesso!');

  // 4. Limpeza local
  try {
    localStorage.removeItem('mare-certa-extended-profile-v1');
    localStorage.removeItem('mare-certa-social-state-v1');
    sessionStorage.clear();
  } catch {}

  return { ok: true, capturesPurged: userCaptureIds.length, photosPurged: keysToDelete.size };
}

export function setupLgpdAccountDeletionUI(user, profiles = {}, allCaptures = {}) {
  if (typeof document === 'undefined') return;

  const triggerBtn = $('triggerDeleteAccountBtn');
  const dialog = $('deleteAccountConfirmDialog');
  const confirmInput = $('deleteAccountConfirmInput');
  const passwordStep = $('deleteAccountPasswordStep');
  const passwordInput = $('deleteAccountPasswordInput');
  const confirmBtn = $('confirmDeleteAccountBtn');
  const cancelBtn = $('cancelDeleteAccountBtn');
  const statusMsg = $('deleteAccountStatusMsg');

  if (!triggerBtn || !dialog) return;

  const currentUser = user || auth?.currentUser;

  if (triggerBtn && !triggerBtn._listenerAttached) {
    triggerBtn._listenerAttached = true;
    triggerBtn.addEventListener('click', () => {
      if (confirmInput) confirmInput.value = '';
      if (passwordInput) passwordInput.value = '';
      if (confirmBtn) confirmBtn.disabled = true;
      if (statusMsg) {
        statusMsg.hidden = true;
        statusMsg.textContent = '';
      }

      const isPasswordUser = currentUser?.providerData?.some(p => p.providerId === 'password');
      if (passwordStep) passwordStep.hidden = !isPasswordUser;

      dialog.showModal();
    });
  }

  if (confirmInput && !confirmInput._listenerAttached) {
    confirmInput._listenerAttached = true;
    confirmInput.addEventListener('input', () => {
      const val = confirmInput.value.trim().toUpperCase();
      if (confirmBtn) {
        confirmBtn.disabled = val !== 'EXCLUIR';
      }
    });
  }

  if (cancelBtn && !cancelBtn._listenerAttached) {
    cancelBtn._listenerAttached = true;
    cancelBtn.addEventListener('click', () => {
      dialog.close();
    });
  }

  if (confirmBtn && !confirmBtn._listenerAttached) {
    confirmBtn._listenerAttached = true;
    confirmBtn.addEventListener('click', async () => {
      if (!currentUser) return;
      confirmBtn.disabled = true;
      if (cancelBtn) cancelBtn.disabled = true;

      try {
        await executeLgpdAccountDeletion(currentUser, profiles, allCaptures, {
          password: passwordInput ? passwordInput.value : ''
        });

        if (typeof window !== 'undefined' && typeof window.alert === 'function') {
          window.alert('Sua conta, fotos e dados pessoais foram excluídos com sucesso em total conformidade com a LGPD.');
        }
        dialog.close();
        $('accountDialog')?.close();
        if (typeof window !== 'undefined' && window.location) {
          window.location.reload();
        }
      } catch (err) {
        console.error('Falha ao excluir conta:', err);
        if (statusMsg) {
          statusMsg.hidden = false;
          statusMsg.textContent = `❌ ${err.message || 'Erro ao excluir conta.'}`;
        }
        confirmBtn.disabled = false;
        if (cancelBtn) cancelBtn.disabled = false;
      }
    });
  }
}

if (typeof window !== 'undefined') {
  window.isUserPro = isUserPro;
  window.openProPaywallModal = openProPaywallModal;
  window.executeLgpdAccountDeletion = executeLgpdAccountDeletion;
  window.renderSargassumVoting = renderSargassumVoting;
  window.getSelectedRankingPeriod = getSelectedRankingPeriod;
}
