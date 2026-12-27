// Opens newly synced skins in the tryout without a new build: the gallery looks
// them up on l2d.su (site-lookup.cjs) in a hidden window and keeps the verified
// mappings on this computer. Anything not exact stays in review and is retried later.
const fs = require('node:fs');
const path = require('node:path');
const { lookupScript, recordFrom } = require('./site-lookup.cjs');
const { alternateModelUrl } = require('./samples.cjs');
const { validLocalRecords, modelInUse } = require('./batch.cjs');

const STORE = '.desktop-data/tryout-auto-verify.json';
const MODEL_PAGE = 'https://l2d.su/azurlane/skins/818011/';
const emptyStore = () => ({ schemaVersion: 1, records: [], attempts: {} });

function loadStore(libraryRoot) {
  const file = path.join(libraryRoot, STORE);
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (
      value?.schemaVersion !== 1 ||
      !Array.isArray(value.records) ||
      !value.attempts ||
      Array.isArray(value.attempts) ||
      typeof value.attempts !== 'object'
    )
      throw new Error('format');
    return value;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      try {
        fs.copyFileSync(file, `${file}.unreadable-${Date.now()}`);
      } catch {
        /* keep going with an empty store */
      }
    }
    return emptyStore();
  }
}
function saveStore(libraryRoot, store) {
  const file = path.join(libraryRoot, STORE),
    temp = `${file}.${process.pid}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(temp, JSON.stringify(store, null, 2) + '\n');
  fs.renameSync(temp, file);
}

// Skins still in review, never verified here, and not tried within retryDays.
function pendingSkins(catalog, availability, store, { now = Date.now(), retryDays = 3, limit = 20 } = {}) {
  const verified = new Set(validLocalRecords(catalog, store.records).map(r => r.id));
  const reviewIds = new Set(availability.filter(row => row.status === 'review').map(row => row.id));
  return catalog.skins
    .filter(skin => reviewIds.has(skin.id) && !verified.has(skin.id))
    .map(skin => {
      const at = Date.parse(store.attempts[skin.id]?.at);
      return { skin, at: Number.isFinite(at) ? at : -Infinity };
    })
    .filter(entry => entry.at <= now - retryDays * 86400000)
    .sort((a, b) => a.at - b.at || b.skin.releaseDate.localeCompare(a.skin.releaseDate))
    .slice(0, limit)
    .map(entry => entry.skin);
}

// Records a lookup outcome; only exact matches become records.
function applyResult(store, skin, result, at = new Date().toISOString()) {
  const record = recordFrom(skin, result, at.slice(0, 10));
  if (record.status === 'matched' && record.candidates.some(c => modelInUse(c.onlineId, skin.id, store.records))) {
    record.status = 'review';
    record.reason = '在线编号已对应其他皮肤，需重新核对';
  }
  store.attempts[skin.id] = { at, status: record.status, reason: record.reason };
  if (record.status === 'matched')
    store.records = [
      ...store.records.filter(r => r?.id !== skin.id),
      { ...record, verifiedAt: at, method: 'site-lookup' }
    ];
  return record;
}

class AutoVerifier {
  constructor({ libraryRoot, parent, partition = 'persist:l2d-auto-verify' }) {
    this.libraryRoot = libraryRoot;
    this.parent = parent;
    this.partition = partition;
  }
  async verify(skins, { progress = () => {} } = {}) {
    if (!skins.length) return { checked: 0, opened: [], unresolved: [] };
    if (this.parent?.isDestroyed()) throw new Error('图鉴已关闭');
    const { BrowserWindow } = require('electron');
    const win = new BrowserWindow({
      show: false,
      width: 1280,
      height: 840,
      webPreferences: {
        partition: this.partition,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    });
    const wc = win.webContents;
    wc.setAudioMuted(true);
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (event, url) => {
      if (!url.startsWith('https://l2d.su/')) event.preventDefault();
    });
    const deny = event => event.preventDefault();
    const session = wc.session;
    session.on('will-download', deny);
    session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    const stop = () => {
      if (!win.isDestroyed()) win.destroy();
    };
    this.parent?.once('closed', stop);
    const active = () => {
      if (win.isDestroyed()) throw new Error('图鉴已关闭');
    };
    async function bounded(action, ms) {
      let timer, cancel;
      try {
        return await Promise.race([
          action,
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('查找超时')), ms);
            cancel = () => reject(new Error('已关闭'));
            win.once('closed', cancel);
          })
        ]);
      } finally {
        clearTimeout(timer);
        win.off('closed', cancel);
      }
    }
    const store = loadStore(this.libraryRoot),
      opened = [],
      unresolved = [];
    // After a site deploy, this window's cache (or the CDN) can keep an old copy of the page that
    // points at removed scripts ("Failed to load module script"), and it never mounts. Then clear
    // this session's cache and try the page's other address, as the tryout's model view does.
    let staleScripts = false;
    wc.on('console-message', details => {
      if (/Failed to load module script/.test(details.message)) staleScripts = true;
    });
    const open = async () => {
      for (const [attempt, url] of [MODEL_PAGE, alternateModelUrl(MODEL_PAGE, { onlineId: '818011' })].entries()) {
        active();
        if (attempt) await session.clearCache().catch(() => {});
        staleScripts = false;
        try {
          await bounded(wc.loadURL(url), 30000);
        } catch {
          active();
          wc.stop();
          continue;
        }
        for (let i = 0; i < 40 && !staleScripts; i++) {
          await new Promise(r => setTimeout(r, 700));
          active();
          if (
            await bounded(
              wc.executeJavaScript(
                "!!document.querySelector('.model-settings-inline') && document.title.includes('「')"
              ),
              5000
            ).catch(() => false)
          )
            return;
        }
      }
      throw new Error('l2d.su 页面未就绪');
    };
    const run = query => bounded(wc.executeJavaScript(lookupScript(query)), 90000);
    try {
      await open();
      for (const [index, skin] of skins.entries()) {
        progress(`正在核对试玩模型 ${index + 1}/${skins.length}：${skin.character}「${skin.name}」`);
        let result;
        try {
          result = await run(skin);
          if (result.error || !result.ships.length) {
            await open();
            result = await run(skin);
          }
        } catch (error) {
          result = { ships: [], candidates: [], error: error.message };
          try {
            await open();
          } catch {
            /* next skin retries */
          }
        }
        active();
        const record = applyResult(store, skin, result);
        (record.status === 'matched' ? opened : unresolved).push({
          id: skin.id,
          character: skin.character,
          name: skin.name,
          reason: record.reason
        });
        saveStore(this.libraryRoot, store);
      }
    } finally {
      this.parent?.off('closed', stop);
      session.off('will-download', deny);
      stop();
    }
    return { checked: skins.length, opened, unresolved };
  }
}

module.exports = { STORE, loadStore, saveStore, pendingSkins, applyResult, AutoVerifier };
