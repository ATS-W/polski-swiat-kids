import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('first launch requires a parent to create a named child profile before the child can enter', () => {
  assert.match(main, /!readChildProfiles\(window\.localStorage\)\.length&&s\.page!=='parents'/);
  assert.match(main, /data-child-onboarding-form/);
  assert.match(main, /id="onboarding-child-name"/);
  assert.match(main, /ПЕРВЫЙ ЗАПУСК · ДЛЯ ВЗРОСЛОГО/);
  assert.match(main, /PIERWSZE URUCHOMIENIE · DLA RODZICA/);
  assert.match(main, /normalizeChildName\(document\.querySelector\('#onboarding-child-name'\)\?\.value\)/);
});

test('first-run onboarding creates or verifies a six-digit parent PIN without storing plaintext', () => {
  assert.match(main, /id="onboarding-parent-pin"/);
  assert.match(main, /id="onboarding-parent-pin-confirm"/);
  assert.match(main, /parentPinHash\(pin,salt\)/);
  assert.match(main, /profileStorage\.setItem\(PARENT_PIN_KEY,JSON\.stringify\(saved\)\)/);
  assert.match(main, /if\(hash!==saved\.hash\)/);
});

test('first-run profile creation migrates legacy progress and activates the new child', () => {
  assert.match(main, /if\(!profiles\.length\)migrateLegacyProgress\(window\.localStorage,id\)/);
  assert.match(main, /window\.localStorage\.setItem\(CHILD_PROFILES_KEY,JSON\.stringify\(profiles\)\)/);
  assert.match(main, /window\.localStorage\.setItem\(ACTIVE_CHILD_PROFILE_KEY,id\)/);
  assert.match(main, /window\.location\.reload\(\)/);
});

test('parent dashboard still allows adding and switching child profiles', () => {
  assert.match(main, /id="child-profile-name"/);
  assert.match(main, /data-child-profile-add/);
  assert.match(main, /data-child-profile-select=/);
  assert.match(main, /ACTIVE_CHILD_PROFILE_KEY,el\.dataset\.childProfileSelect/);
});

test('all learning progress reads and writes use profile-scoped storage', () => {
  assert.match(main, /createProfileStorage\(childProfileStorage,\(\)=>activeChildProfileId\)/);
  assert.match(main, /profileStorage\.setItem\('psk-xp'/);
  assert.match(main, /profileStorage\.setItem\('psk-english-xp'/);
});

test('Leo greets locally using the active first name without sending it in the AI progress snapshot', () => {
  assert.ok(main.includes("childName?(ru?'Привет, ':'Cześć, ')+escHtml(childName)"));
  const start = main.indexOf('function leoProgressSnapshot(){');
  const end = main.indexOf('const englishMastered=', start);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(main.slice(start, end), /childName/);
});

test('child-facing Leo companion has no free-text field and keeps voice plus guided prompts', () => {
  const panel = main.split('function leoCoachPanel(){')[1]?.split('\nfunction leoShowGuide')[0] || '';
  assert.ok(panel);
  assert.doesNotMatch(panel, /type="text"/);
  assert.match(panel, /id="leo-coach-input" type="hidden"/);
  assert.match(panel, /data-leo-mic/);
  assert.match(panel, /data-leo-prompt="help"/);
  assert.match(panel, /data-leo-prompt="next"/);
  assert.match(main, /leoVoiceDraftPending=true/);
  assert.match(main, /document\.querySelector\('\[data-leo-send\]'\)\?\.click\(\)/);
});
