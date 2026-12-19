import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('first launch requires parent account authentication before child profile creation', () => {
  assert.match(main, /!readChildProfiles\(window\.localStorage\)\.length&&s\.page!=='parents'/);
  assert.match(main, /Сначала аккаунт родителя/);
  assert.match(main, /Najpierw konto rodzica/);
  assert.match(main, /firstRun:true/);
  assert.match(main, /mountParentAccountPanel\(app,/);
  assert.match(main, /data-parent-account-root/);
});

test('first-run child profile is created only after the parent account returns a server child', () => {
  const start = main.indexOf('function render(){');
  const end = main.indexOf('const pages=', start);
  const onboarding = main.slice(start, end);
  assert.match(onboarding, /onChildReady:async remoteChild/);
  assert.match(onboarding, /saveRemoteChildMapping\(id,remoteChild\.id\)/);
  assert.match(onboarding, /CHILD_PROFILES_KEY/);
  assert.match(onboarding, /ACTIVE_CHILD_PROFILE_KEY/);
  assert.match(onboarding, /window\.location\.reload\(\)/);
});

test('first-run onboarding distinguishes account password from the six-digit parent-area PIN', () => {
  assert.match(main, /Не используй здесь шестизначный PIN комнаты родителей/);
  assert.match(main, /Nie używaj tutaj 6-cyfrowego PIN-u pokoju rodzica/);
  assert.match(main, /id="onboarding-parent-pin"/);
  assert.match(main, /data-parent-pin-form/);
  assert.match(main, /parentPinHash\(pin,salt\)/);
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
