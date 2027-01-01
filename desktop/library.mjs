import fs from 'node:fs';
import path from 'node:path';
import { parseCatalogScript, serializeCatalog } from '../scripts/lib/catalog.mjs';
import { atomicWrite, jsonText, readJson, safePath } from '../scripts/lib/sync-engine.mjs';

// Called under the update lock, after recovery. A Mac bundle may live in a
// read-only directory and may be replaced in its entirety when upgrading.
export function initializeLibrary(libraryRoot, appRoot) {
  const file = name => safePath(libraryRoot, name);
  const catalog = file('data/catalog.json');
  const mirror = file('data/skins-data.js');
  const config = file('update-config.json');
  fs.mkdirSync(file('assets/skins'), { recursive: true });
  if (!fs.existsSync(config)) atomicWrite(config, fs.readFileSync(path.join(appRoot, 'update-config.json')));

  // If initialization was interrupted, rebuild the missing half from the
  // surviving local copy. Never replace a synced catalog with the bundled one.
  const hasCatalog = fs.existsSync(catalog);
  const hasMirror = fs.existsSync(mirror);
  if (hasCatalog && hasMirror) return;
  const data = hasCatalog
    ? readJson(catalog)
    : hasMirror
      ? parseCatalogScript(fs.readFileSync(mirror, 'utf8'))
      : readJson(path.join(appRoot, 'data/catalog.json'));
  const script = serializeCatalog(data);
  if (!hasCatalog) atomicWrite(catalog, jsonText(data));
  if (!hasMirror) atomicWrite(mirror, script);
}
