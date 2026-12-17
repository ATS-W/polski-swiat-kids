import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root=process.cwd();
const manifest=JSON.parse(await readFile(path.join(root,'public/manifest.webmanifest'),'utf8'));

test('PWA manifest has the required install identity and launch settings',()=>{
  assert.ok(manifest.name);
  assert.ok(manifest.short_name);
  assert.equal(manifest.start_url,'/polski-swiat-kids/');
  assert.equal(manifest.scope,'/polski-swiat-kids/');
  assert.equal(manifest.display,'standalone');
  assert.equal(manifest.prefer_related_applications,false);
});

test('PWA manifest exposes Leo icons at scalable, 192px and 512px sizes',async()=>{
  const icons=manifest.icons||[];
  for(const size of ['any','192x192','512x512']){
    assert.ok(icons.some(icon=>icon.sizes===size&&icon.type==='image/svg+xml'&&icon.purpose==='any'),`missing ${size} Leo icon`);
  }
  for(const icon of icons){
    const prefix='/polski-swiat-kids/';
    assert.ok(icon.src.startsWith(prefix),`icon path must stay under GitHub Pages base: ${icon.src}`);
    const file=path.join(root,'public',icon.src.slice(prefix.length));
    assert.ok(existsSync(file),`icon file missing: ${file}`);
  }
  const svg=await readFile(path.join(root,'public/icons/leo.svg'),'utf8');
  assert.match(svg,/<svg[^>]*width="512"[^>]*height="512"/);
  assert.match(svg,/viewBox="0 0 512 512"/);
});

test('HTML links the manifest and Leo favicon; service worker precaches the PWA shell',async()=>{
  const html=await readFile(path.join(root,'index.html'),'utf8');
  assert.match(html,/rel="manifest" href="\/polski-swiat-kids\/manifest\.webmanifest"/);
  assert.match(html,/rel="icon" type="image\/svg\+xml" href="\/polski-swiat-kids\/icons\/leo\.svg"/);
  const sw=await readFile(path.join(root,'public/sw.js'),'utf8');
  assert.match(sw,/addEventListener\(['"]fetch['"]/);
  assert.match(sw,/manifest\.webmanifest/);
  assert.match(sw,/icons\/leo\.svg/);
});

test('service worker prefers fresh network content and retains an offline fallback',async()=>{
  const sw=await readFile(path.join(root,'public/sw.js'),'utf8');
  assert.match(sw,/polski-swiat-kids-v3/);
  assert.match(sw,/await fetch\(request\)/);
  assert.match(sw,/await cache\.put\(request,response\.clone\(\)\)/);
  assert.match(sw,/A cache write failure must not turn a successful network response into an error/);
  assert.match(sw,/caches\.match\(request\)/);
  assert.match(sw,/request\.mode==='navigate'/);
  assert.match(sw,/keys\.filter\(key=>key\.startsWith\('polski-swiat-kids-'\)/);
});
