import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHILD_DATA_KEYS,
  CHILD_PROFILES_KEY,
  ACTIVE_CHILD_PROFILE_KEY,
  createProfileStorage,
  deleteChildProfile,
  migrateLegacyProgress,
  normalizeChildName,
  renameChildProfile,
  profileStorageKey,
  readChildProfiles,
  resolveActiveProfileId,
  shouldReloadForProfileChange
} from '../src/child-profiles.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test('accepts a first name or nickname and rejects unsafe/overlong input', () => {
  assert.equal(normalizeChildName('  Łucja  '), 'Łucja');
  assert.equal(normalizeChildName("Jean-Luc"), 'Jean-Luc');
  assert.equal(normalizeChildName('A Very Long Full Name'), '');
  assert.equal(normalizeChildName(''), '');
  assert.equal(normalizeChildName('Masha<script>'), '');
});

test('reads only valid child profiles and resolves active profile safely', () => {
  const storage = memoryStorage({
    [CHILD_PROFILES_KEY]: JSON.stringify([
      { id: 'child-12345678', name: 'Artur', createdAt: '2026-12-14' },
      { id: 'bad id', name: 'Ignore' }
    ]),
    [ACTIVE_CHILD_PROFILE_KEY]: 'missing-profile'
  });
  const profiles = readChildProfiles(storage);
  assert.equal(profiles.length, 1);
  assert.equal(resolveActiveProfileId(storage, profiles), 'child-12345678');
});

test('keeps progress separate for two child profiles', () => {
  const storage = memoryStorage();
  let active = 'child-aaaaaaaa';
  const scoped = createProfileStorage(storage, () => active);
  scoped.setItem('psk-xp', '25');
  active = 'child-bbbbbbbb';
  assert.equal(scoped.getItem('psk-xp'), null);
  scoped.setItem('psk-xp', '4');
  active = 'child-aaaaaaaa';
  assert.equal(scoped.getItem('psk-xp'), '25');
  active = 'child-bbbbbbbb';
  assert.equal(scoped.getItem('psk-xp'), '4');
});

test('keeps parent PIN and shared settings global', () => {
  const storage = memoryStorage();
  let active = 'child-aaaaaaaa';
  const scoped = createProfileStorage(storage, () => active);
  scoped.setItem('psk-parent-pin-v1', 'hashed-pin');
  scoped.setItem('psk-lang', 'ru');
  active = 'child-bbbbbbbb';
  assert.equal(scoped.getItem('psk-parent-pin-v1'), 'hashed-pin');
  assert.equal(scoped.getItem('psk-lang'), 'ru');
});

test('migrates existing progress into the first profile without overwriting existing profile data', () => {
  const storage = memoryStorage({
    'psk-xp': '42',
    'psk-polish-stats': '{"tasks":{"1:0":{"correct":3}}}'
  });
  migrateLegacyProgress(storage, 'child-aaaaaaaa');
  assert.equal(storage.getItem(profileStorageKey('child-aaaaaaaa', 'psk-xp')), '42');
  assert.equal(storage.getItem(profileStorageKey('child-aaaaaaaa', 'psk-polish-stats')), '{"tasks":{"1:0":{"correct":3}}}');
  storage.setItem(profileStorageKey('child-aaaaaaaa', 'psk-xp'), '99');
  storage.setItem('psk-xp', '7');
  migrateLegacyProgress(storage, 'child-aaaaaaaa');
  assert.equal(storage.getItem(profileStorageKey('child-aaaaaaaa', 'psk-xp')), '99');
});

test('stores Leo explanation language independently for each child profile', () => {
  const storage = memoryStorage();
  let active = 'child-aaaaaaaa';
  const scoped = createProfileStorage(storage, () => active);
  scoped.setItem('psk-leo-explanation-language', 'ru');
  active = 'child-bbbbbbbb';
  assert.equal(scoped.getItem('psk-leo-explanation-language'), null);
  scoped.setItem('psk-leo-explanation-language', 'pl');
  active = 'child-aaaaaaaa';
  assert.equal(scoped.getItem('psk-leo-explanation-language'), 'ru');
});

test('scopes every known learning and Leo history key to the active profile', () => {
  for (const key of CHILD_DATA_KEYS) {
    assert.equal(profileStorageKey('child-aaaaaaaa', key), 'psk-child-profile:child-aaaaaaaa:' + key);
  }
});


test('renames a child profile after validating and normalizing the name', () => {
  const storage = memoryStorage({
    [CHILD_PROFILES_KEY]: JSON.stringify([
      { id: 'child-aaaaaaaa', name: 'Artur', createdAt: '2026-12-14' },
      { id: 'child-bbbbbbbb', name: 'Mila', createdAt: '2026-12-15' }
    ])
  });
  const result = renameChildProfile(storage, 'child-aaaaaaaa', '  Łukasz  ');
  assert.equal(result.ok, true);
  assert.equal(readChildProfiles(storage)[0].name, 'Łukasz');
  assert.equal(renameChildProfile(storage, 'child-aaaaaaaa', 'Mila').error, 'duplicate-name');
  assert.equal(renameChildProfile(storage, 'child-aaaaaaaa', '<script>').error, 'invalid-name');
});

test('deletes only the selected profile data and preserves other profiles and global settings', () => {
  const firstKey = profileStorageKey('child-aaaaaaaa', 'psk-xp');
  const secondKey = profileStorageKey('child-bbbbbbbb', 'psk-xp');
  const storage = memoryStorage({
    [CHILD_PROFILES_KEY]: JSON.stringify([
      { id: 'child-aaaaaaaa', name: 'Artur', createdAt: '2026-12-14' },
      { id: 'child-bbbbbbbb', name: 'Mila', createdAt: '2026-12-15' }
    ]),
    [ACTIVE_CHILD_PROFILE_KEY]: 'child-aaaaaaaa',
    [firstKey]: '120',
    [secondKey]: '45',
    'psk-parent-pin-v1': 'hashed-parent-pin',
    'psk-lang': 'ru',
    'psk-leo-access-code-v1': 'global-leo-code'
  });
  const result = deleteChildProfile(storage, 'child-aaaaaaaa', 'child-aaaaaaaa');
  assert.equal(result.ok, true);
  assert.equal(result.activeProfileId, 'child-bbbbbbbb');
  assert.equal(storage.getItem(firstKey), null);
  assert.equal(storage.getItem(secondKey), '45');
  assert.equal(storage.getItem(ACTIVE_CHILD_PROFILE_KEY), 'child-bbbbbbbb');
  assert.equal(storage.getItem('psk-parent-pin-v1'), 'hashed-parent-pin');
  assert.equal(storage.getItem('psk-lang'), 'ru');
  assert.equal(storage.getItem('psk-leo-access-code-v1'), 'global-leo-code');
  assert.deepEqual(readChildProfiles(storage).map(profile => profile.id), ['child-bbbbbbbb']);
});

test('does not delete the last child profile or change global state', () => {
  const key = profileStorageKey('child-aaaaaaaa', 'psk-xp');
  const storage = memoryStorage({
    [CHILD_PROFILES_KEY]: JSON.stringify([
      { id: 'child-aaaaaaaa', name: 'Artur', createdAt: '2026-12-14' }
    ]),
    [ACTIVE_CHILD_PROFILE_KEY]: 'child-aaaaaaaa',
    [key]: '120',
    'psk-parent-pin-v1': 'hashed-parent-pin'
  });
  const result = deleteChildProfile(storage, 'child-aaaaaaaa', 'child-aaaaaaaa');
  assert.equal(result.ok, false);
  assert.equal(result.error, 'last-profile');
  assert.equal(storage.getItem(key), '120');
  assert.equal(storage.getItem(ACTIVE_CHILD_PROFILE_KEY), 'child-aaaaaaaa');
  assert.equal(storage.getItem('psk-parent-pin-v1'), 'hashed-parent-pin');
});


test('reloads another tab when the active child profile changes', () => {
  assert.equal(shouldReloadForProfileChange({
    key: ACTIVE_CHILD_PROFILE_KEY,
    oldValue: 'child-aaaaaaaa',
    newValue: 'child-bbbbbbbb'
  }, 'child-aaaaaaaa'), true);
  assert.equal(shouldReloadForProfileChange({
    key: ACTIVE_CHILD_PROFILE_KEY,
    oldValue: 'child-aaaaaaaa',
    newValue: 'child-aaaaaaaa'
  }, 'child-aaaaaaaa'), false);
  assert.equal(shouldReloadForProfileChange({
    key: ACTIVE_CHILD_PROFILE_KEY,
    oldValue: 'child-aaaaaaaa',
    newValue: null
  }, 'child-aaaaaaaa'), true);
});

test('reloads another tab when the child profile list changes, but ignores unrelated storage events', () => {
  assert.equal(shouldReloadForProfileChange({
    key: CHILD_PROFILES_KEY,
    oldValue: '[]',
    newValue: '[{"id":"child-aaaaaaaa","name":"Artur"}]'
  }, 'child-aaaaaaaa'), true);
  assert.equal(shouldReloadForProfileChange({
    key: CHILD_PROFILES_KEY,
    oldValue: '[]',
    newValue: '[]'
  }, 'child-aaaaaaaa'), false);
  assert.equal(shouldReloadForProfileChange({
    key: 'psk-xp',
    oldValue: '10',
    newValue: '20'
  }, 'child-aaaaaaaa'), false);
  assert.equal(shouldReloadForProfileChange({
    key: null,
    oldValue: null,
    newValue: null
  }, 'child-aaaaaaaa'), false);
});
