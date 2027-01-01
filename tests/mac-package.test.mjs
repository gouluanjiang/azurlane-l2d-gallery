import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { stageMacApp } from '../desktop/build-mac.mjs';
import { initializeLibrary } from '../desktop/library.mjs';
import { serializeCatalog } from '../scripts/lib/catalog.mjs';

test('Mac bundle seeds a separate library with the gallery and full tryout enabled', async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-gallery-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const app = path.join(tmp, '碧蓝航线图鉴.app', 'Contents', 'Resources', 'app');
  stageMacApp(app);
  const read = file => fs.readFileSync(path.join(app, file), 'utf8');
  const manifest = JSON.parse(read('package.json'));
  const require = createRequire(path.join(app, 'package.json'));
  const batch = require('./desktop/tryout/batch.cjs');
  assert.equal(manifest.galleryTryout, batch.fullRelease);
  assert.ok(fs.existsSync(path.join(app, manifest.main)));
  assert.match(read('index.html'), /href="desktop\/desktop.css"/);
  assert.match(read('index.html'), /src="desktop\/renderer.js"/);

  const library = path.join(tmp, 'Application Support', '碧蓝航线图鉴');
  fs.mkdirSync(library, { recursive: true });
  const { initializeLibrary } = await import(pathToFileURL(path.join(app, 'desktop/library.mjs')));
  initializeLibrary(library, app);
  const catalog = JSON.parse(fs.readFileSync(path.join(library, 'data/catalog.json'), 'utf8'));
  assert.deepEqual(catalog, JSON.parse(read('data/catalog.json')));
  assert.ok(batch.batchFrom(catalog, manifest.galleryTryout).samples.length > 0);
  assert.ok(fs.existsSync(path.join(library, 'assets/skins')));
  for (const file of ['assets', '.desktop-data', 'node_modules', 'desktop/Launcher.cs']) {
    assert.equal(fs.existsSync(path.join(app, file)), false);
  }
});

test('Mac startup preserves user data and recovers an interrupted catalog initialization', t => {
  const library = fs.mkdtempSync(path.join(os.tmpdir(), 'mac-library-'));
  t.after(() => fs.rmSync(library, { recursive: true, force: true }));
  const app = path.resolve(import.meta.dirname, '..');
  const file = name => path.join(library, name);
  initializeLibrary(library, app);
  const catalog = file('data/catalog.json');
  const mirror = file('data/skins-data.js');
  const synced = { ...JSON.parse(fs.readFileSync(catalog, 'utf8')), version: 'synced' };
  const prefs = file('update-config.json');
  const favorite = file('.desktop-data/favorites.json');
  fs.mkdirSync(file('.desktop-data'));
  fs.writeFileSync(favorite, '["saved"]');
  fs.writeFileSync(prefs, '{"branch":"custom"}');
  fs.writeFileSync(catalog, JSON.stringify(synced));
  fs.unlinkSync(mirror);
  initializeLibrary(library, app);
  assert.equal(fs.readFileSync(mirror, 'utf8'), serializeCatalog(synced));
  fs.unlinkSync(catalog);
  initializeLibrary(library, app);
  initializeLibrary(library, app);
  assert.deepEqual(JSON.parse(fs.readFileSync(catalog, 'utf8')), synced);
  assert.equal(fs.readFileSync(favorite, 'utf8'), '["saved"]');
  assert.equal(fs.readFileSync(prefs, 'utf8'), '{"branch":"custom"}');
});
