import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const script = await readFile(new URL('../../tools/Update-CloudflareSiteOrigin.ps1', import.meta.url), 'utf8');

test('site origin sync reads site-url.txt and strictly validates the application URL', () => {
  assert.match(script, /site-url\.txt/);
  assert.match(script, /\$uri\.Scheme -ne 'https'/);
  assert.match(script, /\$uri\.IsDefaultPort/);
  assert.match(script, /\^\[a-z0-9-\]\+\\\.trycloudflare\\\.com\$/);
  assert.match(script, /\$uri\.AbsolutePath -ne \$ExpectedSitePath/);
  assert.match(script, /\$uri\.Query/);
  assert.match(script, /\$uri\.Fragment/);
  assert.match(script, /\$uri\.UserInfo/);
});

test('site origin sync verifies the family gateway before reading Cloudflare credentials', () => {
  const gatewayCheck = script.indexOf('Test-FamilyGateway -Origin $origin');
  const configRead = script.indexOf('$config = Get-Config');
  assert.ok(gatewayCheck >= 0);
  assert.ok(configRead > gatewayCheck);
  assert.match(script, /\$status -ne 401/);
  assert.match(script, /__site-access\/login/);
  assert.match(script, /no-store/);
});

test('site origin sync changes only SITE_ORIGIN and verifies preservation of other bindings', () => {
  assert.match(script, /\$_.name -ne 'SITE_ORIGIN'/);
  assert.match(script, /SITE_ORIGIN = \[ordered\]@\{/);
  assert.match(script, /type = 'plain_text'/);
  assert.match(script, /unexpected changes to other Worker bindings/);
  assert.match(script, /\$LatestVersionId/);
  assert.match(script, /percentage\] -ne 100|percentage -ne 100/);
});

test('site origin sync is opt-in and does not install or modify scheduled tasks', () => {
  assert.match(script, /param\(\[switch\]\$Once\)/);
  assert.match(script, /if \(-not \$Once\)/);
  assert.doesNotMatch(script, /Register-ScheduledTask|Set-ScheduledTask|Start-ScheduledTask/);
});
