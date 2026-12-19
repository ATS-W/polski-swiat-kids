import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const installer = readFileSync(new URL('../INSTALL_DATA_SERVER.ps1', import.meta.url), 'utf8');

test('existing data-server task is verified and not re-registered', () => {
  const existingCheck = installer.indexOf('$existingTask = Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue');
  const registration = installer.indexOf('Register-ScheduledTask -TaskName $TaskName');
  assert.ok(existingCheck >= 0, 'installer must inspect the existing task');
  assert.ok(registration > existingCheck, 'task registration must follow the existing-task check');

  const existingBranch = installer.slice(existingCheck, registration);
  assert.match(existingBranch, /if \(\$existingTask\)/);
  assert.match(existingBranch, /\$existingTask\.Actions/);
  assert.match(existingBranch, /\$launcherScript/);
  assert.match(existingBranch, /\$StartScript/);
  assert.match(existingBranch, /refusing to overwrite it/);
  assert.doesNotMatch(existingBranch, /Register-ScheduledTask/);
});

test('only a missing task is registered, without forced replacement', () => {
  assert.match(installer, /\}\s*else\s*\{[\s\S]*?Register-ScheduledTask -TaskName \$TaskName/);
  assert.doesNotMatch(installer, /Register-ScheduledTask[^\r\n]*-Force/);
  assert.match(installer, /already exists and its launcher is valid; leaving its registration unchanged/);
});

test('existing task validation compares the launcher paths case-insensitively', () => {
  assert.match(installer, /\[System\.StringComparison\]::OrdinalIgnoreCase/);
  assert.match(installer, /\$existingExecutable/);
  assert.match(installer, /\$existingArguments\.IndexOf\(\$launcherScript/);
  assert.match(installer, /\$existingArguments\.IndexOf\(\$StartScript/);
});
