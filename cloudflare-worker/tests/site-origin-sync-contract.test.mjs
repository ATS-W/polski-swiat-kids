import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../../tools/Update-CloudflareSiteOrigin.ps1', import.meta.url), 'utf8');

test('site origin sync reads the site URL file and enforces the application path', () => {
  assert.match(script, /site-url\.txt/);
  assert.match(script, /https/);
  assert.match(script, /IsDefaultPort/);
  assert.match(script, /\\\.trycloudflare\\\.com/);
  assert.match(script, /\/polski-swiat-kids\//);
  assert.match(script, /Query -or \$uri\.Fragment -or \$uri\.UserInfo/);
});

test('site origin sync requires the unauthenticated family gateway response before Cloudflare access', () => {
  const gatewayCheck = script.indexOf('function Test-FamilyGateway');
  const configRead = script.indexOf('$config = Get-Config');
  assert.ok(gatewayCheck >= 0);
  assert.ok(configRead > gatewayCheck);
  assert.match(script, /\$status -ne 401/);
  assert.match(script, /__site-access\/login/);
  assert.match(script, /no-store/);
});

test('site origin sync only patches SITE_ORIGIN and preserves every other binding', () => {
  assert.match(script, /Where-Object \{ \$_.name -ne 'SITE_ORIGIN' \}/);
  assert.match(script, /SITE_ORIGIN = \[ordered\]@\{ type = 'plain_text'; text = \$origin \}/);
  assert.match(script, /unexpected changes to other Worker bindings/);
  assert.match(script, /versions\[0\]\.percentage -ne 100/);
  assert.match(script, /version_id -ne \$VersionId/);
});

test('site origin sync is opt-in and does not install or modify scheduled tasks', () => {
  assert.match(script, /param\(\[switch\]\$Once\)/);
  assert.match(script, /if \(-not \$Once\)/);
  assert.doesNotMatch(script, /Register-ScheduledTask|Set-ScheduledTask|Start-ScheduledTask/);
});
