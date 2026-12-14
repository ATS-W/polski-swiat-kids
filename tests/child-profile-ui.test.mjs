import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

test('app starts with a parent-only profile setup gate when no child profile exists', () => {
  assert.match(main, /!readChildProfiles\(window\.localStorage\)\.length&&s\.page!=='parents'/);
  assert.match(main, /data-page="parents"/);
});

test('parent dashboard allows adding and switching child profiles', () => {
  assert.match(main, /id="child-profile-name"/);
  assert.match(main, /data-child-profile-add/);
  assert.match(main, /data-child-profile-select=/);
  assert.match(main, /migrateLegacyProgress\(window\.localStorage,id\)/);
  assert.match(main, /ACTIVE_CHILD_PROFILE_KEY,el\.dataset\.childProfileSelect/);
});

test('all learning progress reads and writes use profile-scoped storage', () => {
  assert.match(main, /createProfileStorage\(childProfileStorage,\(\)=>activeChildProfileId\)/);
  assert.match(main, /profileStorage\.setItem\('psk-xp'/);
  assert.match(main, /profileStorage\.setItem\('psk-english-xp'/);
});

test('Leo receives the active first name as part of the current progress snapshot', () => {
  assert.match(main, /childName:activeChildProfile\(\)\?\.name\|\|''/);
  assert.ok(main.includes("childName?(ru?'Привет, ':'Cześć, ')+escHtml(childName)"));
});
