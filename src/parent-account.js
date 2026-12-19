import { createDataSyncClient, DataSyncError } from './data-sync.js';

export const REMOTE_CHILD_MAP_KEY = 'psk-parent-remote-child-map-v1';

function notifyProgressSync() {
  if (typeof globalThis.dispatchEvent === 'function' && typeof globalThis.Event === 'function') {
    globalThis.dispatchEvent(new Event('psk:progress-sync'));
  }
}
const REMOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LOCAL_ID = /^[a-zA-Z0-9-]{8,80}$/;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

export function readRemoteChildMappings(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage.getItem(REMOTE_CHILD_MAP_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const result = {};
    const usedRemoteIds = new Set();
    for (const [localId, remoteId] of Object.entries(value)) {
      if (!LOCAL_ID.test(localId) || typeof remoteId !== 'string' || !REMOTE_ID.test(remoteId) || usedRemoteIds.has(remoteId)) continue;
      result[localId] = remoteId;
      usedRemoteIds.add(remoteId);
    }
    return result;
  } catch { return {}; }
}

export function saveRemoteChildMapping(localId, remoteId, storage = globalThis.localStorage) {
  if (!LOCAL_ID.test(String(localId || '')) || !REMOTE_ID.test(String(remoteId || ''))) {
    throw new TypeError('Invalid local or remote child profile ID.');
  }
  const mappings = readRemoteChildMappings(storage);
  const existingLocalId = Object.keys(mappings).find(id => id !== localId && mappings[id] === remoteId);
  if (existingLocalId) throw new Error('REMOTE_CHILD_ALREADY_LINKED');
  mappings[localId] = remoteId;
  storage.setItem(REMOTE_CHILD_MAP_KEY, JSON.stringify(mappings));
  return mappings;
}

export async function ensureRemoteChildProfile({ client, profile, children = [], storage = globalThis.localStorage } = {}) {
  if (!client || typeof client.createChild !== 'function' || !profile ||
      !LOCAL_ID.test(String(profile.id || '')) || typeof profile.name !== 'string' || !profile.name.trim()) {
    throw new TypeError('A parent client and valid active child profile are required.');
  }
  const mappings = readRemoteChildMappings(storage);
  if (mappings[profile.id] && children.some(item => item?.id === mappings[profile.id])) {
    return { status: 'already-linked', childId: mappings[profile.id] };
  }
  if (mappings[profile.id]) {
    // A server reset or account change can leave a browser-side mapping to a deleted
    // remote child. Remove only this stale mapping, then resolve against this account.
    delete mappings[profile.id];
    storage.setItem(REMOTE_CHILD_MAP_KEY, JSON.stringify(mappings));
  }
  const used = new Set(Object.values(mappings));
  const matches = children.filter(item =>
    item && typeof item.id === 'string' && !used.has(item.id) &&
    String(item.name || '').trim().toLocaleLowerCase() === profile.name.trim().toLocaleLowerCase()
  );
  if (matches.length > 1) return { status: 'ambiguous', matches: matches.map(item => item.id) };
  if (matches.length === 1) {
    saveRemoteChildMapping(profile.id, matches[0].id, storage);
    return { status: 'linked', childId: matches[0].id };
  }
  const child = await client.createChild(profile.name);
  saveRemoteChildMapping(profile.id, child.id, storage);
  return { status: 'created', child };
}

function copy(key, lang) {
  const ru = {
    title: '☁️ Родительский аккаунт и синхронизация',
    intro: 'Аккаунт позволит связать профили между устройствами. Сначала войдите или создайте аккаунт.',
    username: 'Имя аккаунта', password: 'Пароль (не менее 12 символов)', setupToken: 'Одноразовый код владельца или приглашение', setupTokenHelp: 'Для первого аккаунта возьми код на домашнем ПК: %LOCALAPPDATA%\\PolskiSwiatKids\\data\\owner-setup-code.txt. Для следующих аккаунтов нужен код-приглашение.',
    login: 'Войти', register: 'Создать аккаунт', logout: 'Выйти',
    logged: 'Вы вошли как', children: 'Профили в аккаунте',
    current: 'Текущий профиль', link: 'Привязать выбранный профиль',
    create: 'Создать профиль ребёнка в аккаунте',
    linked: 'Локальный профиль связан с серверным профилем',
    noProfile: 'Сначала создайте локальный профиль ребёнка.',
    noRemote: 'В аккаунте пока нет детских профилей.',
    pending: 'Проверяем аккаунт…',
    note: 'После привязки профиля учебный прогресс объединяется с сервером автоматически. При отсутствии сети данные останутся на устройстве и синхронизируются при восстановлении соединения.',
    select: 'Выберите существующий профиль', firstRunTitle: 'Создайте профиль ребёнка', firstRunIntro: 'Теперь выберите ребёнка в аккаунте или создайте новый профиль.', childName: 'Имя ребёнка', useChild: 'Продолжить с этим профилем', createFirstChild: 'Создать профиль и начать', childNameRequired: 'Введите имя ребёнка (до 24 символов).', remoteAlreadyLinked: 'Этот серверный профиль уже связан с другим локальным профилем.', error: 'Не удалось выполнить запрос.'
  };
  const pl = {
    title: '☁️ Konto rodzica i synchronizacja',
    intro: 'Konto pozwoli połączyć profile między urządzeniami. Najpierw zaloguj się lub utwórz konto.',
    username: 'Nazwa konta', password: 'Hasło (co najmniej 12 znaków)', setupToken: 'Jednorazowy kod właściciela lub zaproszenie', setupTokenHelp: 'Do pierwszego konta użyj kodu z komputera domowego: %LOCALAPPDATA%\\PolskiSwiatKids\\data\\owner-setup-code.txt. Kolejne konta wymagają kodu zaproszenia.',
    login: 'Zaloguj się', register: 'Utwórz konto', logout: 'Wyloguj',
    logged: 'Zalogowano jako', children: 'Profile na koncie',
    current: 'Aktywny profil', link: 'Połącz wybrany profil',
    create: 'Utwórz profil dziecka na koncie',
    linked: 'Profil lokalny jest połączony z profilem serwerowym',
    noProfile: 'Najpierw utwórz lokalny profil dziecka.',
    noRemote: 'Konto nie ma jeszcze profili dzieci.',
    pending: 'Sprawdzanie konta…',
    note: 'Po połączeniu profilu postępy są automatycznie łączone z serwerem. Bez internetu dane pozostają na urządzeniu i zsynchronizują się po odzyskaniu połączenia.',
    select: 'Wybierz istniejący profil', firstRunTitle: 'Utwórz profil dziecka', firstRunIntro: 'Teraz wybierz dziecko na koncie lub utwórz nowy profil.', childName: 'Imię dziecka', useChild: 'Kontynuuj z tym profilem', createFirstChild: 'Utwórz profil i rozpocznij', childNameRequired: 'Wpisz imię dziecka (do 24 znaków).', remoteAlreadyLinked: 'Ten profil serwerowy jest już połączony z innym profilem lokalnym.', error: 'Nie udało się wykonać żądania.'
  };
  return (lang === 'pl' ? pl : ru)[key];
}

function panelMarkup(state, options) {
  const t = key => copy(key, options.language);
  const profile = options.profiles.find(item => item.id === options.activeProfileId);
  const mappings = readRemoteChildMappings();
  const remoteId = profile ? mappings[profile.id] : '';
  const remote = state.children.find(item => item.id === remoteId);
  let auth = '';
  if (state.user) {
    auth = '<div class="parent-account-session"><p>' + t('logged') + ': <strong>' +
      escapeHtml(state.user.username || '') + '</strong></p><button class="secondary" type="button" data-parent-account-logout ' +
      (state.busy ? 'disabled' : '') + '>' + t('logout') + '</button></div>';
  } else {
    auth = '<form class="parent-account-form" data-parent-account-form>' +
      '<label>' + t('username') + '<input name="username" minlength="3" maxlength="32" autocomplete="username" required></label>' +
      '<label>' + t('password') + '<input name="password" type="password" minlength="12" maxlength="128" autocomplete="current-password" required></label>' +
      '<label>' + t('setupToken') + '<input name="setupToken" type="password" maxlength="160" autocomplete="off"></label>' +
      '<small class="muted">' + t('setupTokenHelp') + '</small>' +
      '<div class="parent-account-actions"><button class="primary" type="submit" data-account-mode="login" ' +
      (state.busy ? 'disabled' : '') + '>' + t('login') + '</button><button class="secondary" type="submit" data-account-mode="register" ' +
      (state.busy ? 'disabled' : '') + '>' + t('register') + '</button></div></form>';
  }

  let linking = '';
  if (state.user && options.firstRun) {
    const mappedIds = new Set(Object.values(mappings));
    const availableChildren = state.children.filter(child => !mappedIds.has(child.id));
    linking = '<h3>' + t('firstRunTitle') + '</h3><p>' + t('firstRunIntro') + '</p>';
    if (availableChildren.length) {
      linking += '<form class="parent-account-link-form" data-parent-first-run-link-form><label>' + t('select') +
        '<select name="remoteChildId" required><option value="">—</option>' +
        availableChildren.map(child => '<option value="' + escapeHtml(child.id) + '">' +
          escapeHtml(child.name || child.id) + '</option>').join('') +
        '</select></label><button class="primary" type="submit" ' + (state.busy ? 'disabled' : '') +
        '>' + t('useChild') + '</button></form>';
    }
    linking += '<form class="parent-account-form" data-parent-first-run-create-form>' +
      '<label>' + t('childName') + '<input name="childName" maxlength="24" autocomplete="off" required></label>' +
      '<button class="secondary" type="submit" ' + (state.busy ? 'disabled' : '') + '>' + t('createFirstChild') + '</button></form>';
  } else if (state.user && profile) {
    if (remote) {
      linking = '<p class="parent-account-linked" role="status">✓ ' + t('linked') + ': <strong>' +
        escapeHtml(remote.name || remote.id) + '</strong></p>';
    } else {
      linking = '<p>' + t('current') + ': <strong>' + escapeHtml(profile.name) + '</strong></p>';
      if (state.children.length) {
        linking += '<form class="parent-account-link-form" data-parent-link-form><label>' + t('select') +
          '<select name="remoteChildId" required><option value="">—</option>' +
          state.children.map(child => '<option value="' + escapeHtml(child.id) + '">' +
            escapeHtml(child.name || child.id) + '</option>').join('') +
          '</select></label><button class="primary" type="submit" ' + (state.busy ? 'disabled' : '') +
          '>' + t('link') + '</button></form>';
      } else {
        linking += '<p class="muted">' + t('noRemote') + '</p>';
      }
      linking += '<button class="secondary" type="button" data-parent-account-create-child ' +
        (state.busy ? 'disabled' : '') + '>' + t('create') + '</button>';
    }
  } else if (state.user) {
    linking = '<p class="muted">' + t('noProfile') + '</p>';
  }

  return '<section class="parent-panel parent-account-panel" data-parent-account-root>' +
    '<h2>' + t('title') + '</h2><p>' + t('intro') + '</p>' + auth +
    (state.busy ? '<p class="muted" role="status">' + t('pending') + '</p>' : '') +
    (state.error ? '<p class="parent-account-error" role="alert">' + escapeHtml(state.error) + '</p>' : '') +
    (state.user ? '<h3>' + t('children') + '</h3>' + linking : '') +
    '<p class="muted parent-account-note">' + t('note') + '</p></section>';
}

export function mountParentAccountPanel(app, options) {
  if (!app || !options || typeof options.apiBase !== 'string') return;
  app.__parentAccountOptions = options;
  const getOptions = () => app.__parentAccountOptions || options;
  const root = app.querySelector('[data-parent-account-root]');
  const state = app.__parentAccountState || (app.__parentAccountState = {
    apiBase: '', client: null, user: null, children: [], busy: false, error: '', loaded: false
  });
  if (state.apiBase !== options.apiBase) {
    Object.assign(state, { apiBase: options.apiBase, client: null, user: null, children: [], loaded: false });
  }
  if (!state.client) {
    try { state.client = createDataSyncClient({ apiBase: options.apiBase }); }
    catch { state.error = 'API gateway URL is not configured.'; }
  }

  const render = () => {
    const existing = app.querySelector('[data-parent-account-root]');
    if (existing) existing.outerHTML = panelMarkup(state, getOptions());
    else app.querySelector('main')?.insertAdjacentHTML('afterbegin', panelMarkup(state, getOptions()));
  };

  const refresh = async () => {
    if (!state.client || !state.client.isAuthenticated) {
      state.user = null; state.children = []; state.loaded = true; render(); return;
    }
    state.busy = true; state.error = ''; render();
    try {
      const results = await Promise.all([state.client.me(), state.client.listChildren()]);
      state.user = results[0].user || results[0];
      state.children = results[1];
      const options = getOptions();
      const profile = options.profiles.find(item => item.id === options.activeProfileId);
      if (profile) {
        const linked = await ensureRemoteChildProfile({
          client: state.client,
          profile,
          children: state.children
        });
        if (linked.status === 'created') state.children.push(linked.child);
        if (linked.status === 'created' || linked.status === 'linked') notifyProgressSync();
        if (linked.status !== 'ambiguous') {
          globalThis.dispatchEvent?.(new Event('psk:leo-session-refresh'));
        }
      }
    } catch (error) {
      if (error instanceof DataSyncError && error.status === 401) {
        await state.client.logout().catch(() => {});
        state.user = null; state.children = [];
      } else {
        state.error = error?.message || copy('error', getOptions().language);
      }
    } finally {
      state.busy = false; state.loaded = true; render();
    }
  };

  if (!app.dataset.parentAccountEventsBound) {
    app.dataset.parentAccountEventsBound = '1';
    app.addEventListener('submit', async event => {
      const form = event.target.closest('[data-parent-account-form], [data-parent-link-form], [data-parent-first-run-link-form], [data-parent-first-run-create-form]');
      if (!form) return;
      event.preventDefault();
      const current = app.__parentAccountState;
      if (!current?.client || current.busy) return;
      current.busy = true; current.error = ''; render();
      try {
        if (form.matches('[data-parent-account-form]')) {
          const username = String(form.elements.username.value || '').trim();
          const password = String(form.elements.password.value || '');
          if (event.submitter?.dataset.accountMode === 'register') {
            const setupToken = String(form.elements.setupToken?.value || '').trim();
            await current.client.register({ username, password, setupToken });
          } else {
            await current.client.login({ username, password });
          }
          notifyProgressSync();
        } else if (form.matches('[data-parent-first-run-link-form]')) {
          const remoteId = String(form.elements.remoteChildId.value || '');
          const child = current.children.find(item => item.id === remoteId);
          if (!child || Object.values(readRemoteChildMappings()).includes(remoteId)) throw new Error('Choose an available child profile.');
          if (typeof getOptions().onChildReady !== 'function') throw new Error('First-run child setup is unavailable.');
          await getOptions().onChildReady(child);
          notifyProgressSync();
          return;
        } else if (form.matches('[data-parent-first-run-create-form]')) {
          const rawName = String(form.elements.childName.value || '');
          const normalize = getOptions().normalizeChildName;
          const name = typeof normalize === 'function' ? normalize(rawName) : rawName.trim();
          if (!name || name.length > 24) throw new Error(copy('childNameRequired', getOptions().language));
          const child = await current.client.createChild(name);
          if (typeof getOptions().onChildReady !== 'function') throw new Error('First-run child setup is unavailable.');
          await getOptions().onChildReady(child);
          notifyProgressSync();
          return;
        } else {
          const profile = getOptions().profiles.find(item => item.id === getOptions().activeProfileId);
          const remoteId = String(form.elements.remoteChildId.value || '');
          if (!profile) throw new Error(copy('noProfile', getOptions().language));
          if (!current.children.some(item => item.id === remoteId)) throw new Error('Choose a valid server profile.');
          try { saveRemoteChildMapping(profile.id, remoteId); notifyProgressSync(); }
          catch (error) {
            if (error?.message === 'REMOTE_CHILD_ALREADY_LINKED') throw new Error(copy('remoteAlreadyLinked', getOptions().language));
            throw error;
          }
        }
        current.busy = false;
        await refresh();
      } catch (error) {
        current.busy = false; current.error = error?.message || copy('error', getOptions().language); render();
      }
    });
    app.addEventListener('click', async event => {
      const logout = event.target.closest('[data-parent-account-logout]');
      const create = event.target.closest('[data-parent-account-create-child]');
      const current = app.__parentAccountState;
      if (!current?.client || current.busy) return;
      if (logout) {
        current.busy = true; await current.client.logout().catch(() => {});
        current.user = null; current.children = []; current.busy = false; current.error = '';
        sessionStorage.removeItem('psk-leo-child-session-v1');
        sessionStorage.removeItem('psk-leo-child-session-expiry-v1');
        sessionStorage.removeItem('psk-leo-child-session-child-v1');
        globalThis.dispatchEvent?.(new Event('psk:leo-session-refresh'));
        render();
      } else if (create) {
        const profile = getOptions().profiles.find(item => item.id === getOptions().activeProfileId);
        if (!profile) return;
        current.busy = true; current.error = ''; render();
        try {
          const child = await current.client.createChild(profile.name);
          saveRemoteChildMapping(profile.id, child.id);
          notifyProgressSync();
          current.children = await current.client.listChildren();
          globalThis.dispatchEvent?.(new Event('psk:leo-session-refresh'));
        } catch (error) {
          current.error = error?.message || copy('error', getOptions().language);
        } finally { current.busy = false; render(); }
      }
    });
  }

  if (!root) render();
  if (!state.loaded && !state.busy) refresh();
}
