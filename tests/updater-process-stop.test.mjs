import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const updater = readFileSync(new URL('../tools/Update-PolskiSwiat.ps1', import.meta.url), 'utf8');

function getFunctionBody(name, nextFunction) {
  const start = updater.indexOf(`function ${name} {`);
  assert.notEqual(start, -1, `missing function ${name}`);
  const end = updater.indexOf(`function ${nextFunction} {`, start);
  assert.notEqual(end, -1, `missing function boundary ${nextFunction}`);
  return updater.slice(start, end);
}

test('Vite stop handles a process exiting between discovery and Stop-Process', () => {
  const body = getFunctionBody('Stop-PublicPreview', 'Start-PublicWebsite');
  assert.match(body, /try\s*\{[\s\S]*?Stop-Process -Id \$process\.ProcessId -Force -ErrorAction Stop[\s\S]*?\}\s*catch\s*\{/);
  assert.match(body, /Get-CimInstance Win32_Process -Filter "ProcessId = \$\(\[int\]\$process\.ProcessId\)" -ErrorAction Stop/);
  assert.match(body, /if \(\$stillPresent\.Count -gt 0\)\s*\{\s*throw/);
  assert.match(body, /exited during stop; treating it as stopped/);
});

test('Vite shutdown remains fail-closed until every captured process has exited', () => {
  const body = getFunctionBody('Stop-PublicPreview', 'Start-PublicWebsite');
  assert.match(body, /trackedIds/);
  assert.match(body, /Vite Preview process tree, including child processes, has stopped/);
  assert.match(body, /Vite Preview process tree did not stop; refusing to run npm ci/);

  const finalPreflight = updater.indexOf('Vite Preview processes remain before npm ci');
  const npmInstall = updater.indexOf('& npm.cmd ci --ignore-scripts', finalPreflight);
  assert.ok(finalPreflight >= 0, 'missing final Vite preflight');
  assert.ok(npmInstall > finalPreflight, 'npm ci must remain after the final Vite preflight');
});
