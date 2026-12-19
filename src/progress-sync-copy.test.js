import test from 'node:test';
import assert from 'node:assert/strict';
import { getProgressSyncNotice } from './progress-sync-copy.js';

test('Polish progress notice explains local-first and parent-linked server synchronization', () => {
  const ru = getProgressSyncNotice('ru', 'polish');
  const pl = getProgressSyncNotice('pl', 'polish');
  assert.match(ru, /на этом устройстве/);
  assert.match(ru, /входа родителя и привязки профиля/);
  assert.match(ru, /синхронизируется с сервером/);
  assert.match(pl, /na tym urządzeniu/);
  assert.match(pl, /zalogowaniu rodzica i połączeniu profilu/);
  assert.match(pl, /synchronizowane z serwerem/);
});

test('English progress notice explicitly preserves independent Polish and English progress', () => {
  const ru = getProgressSyncNotice('ru', 'english');
  const pl = getProgressSyncNotice('pl', 'english');
  assert.match(ru, /отдельно от польского/);
  assert.match(ru, /синхронизируется с сервером/);
  assert.match(pl, /oddzielone od polskiego/);
  assert.match(pl, /synchronizowane z serwerem/);
});

test('unknown interface languages safely fall back to Polish copy', () => {
  assert.equal(getProgressSyncNotice('en', 'polish'), getProgressSyncNotice('pl', 'polish'));
});
