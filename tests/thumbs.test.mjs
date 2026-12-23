import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import thumbs from '../desktop/thumbs.cjs';
import policy from '../desktop/policy.cjs';

test('thumbnail requests map only to artwork files', () => {
  assert.equal(thumbs.thumbSource('thumbs/assets/skins/060.jpg'), 'assets/skins/060.jpg');
  for (const value of ['assets/skins/060.jpg', 'thumbs/data/skins-data.js', 'thumbs/assets/skins/../x.jpg', 'thumbs/assets/skins/a/b.jpg', 'thumbs/assets/skins/code.js', 'thumbs/assets/guides/a.png', null])
    assert.equal(thumbs.thumbSource(value), null);
  assert.equal(policy.thumbnailSource('l2d://gallery/thumbs/assets/skins/060.jpg'), 'assets/skins/060.jpg');
  assert.equal(policy.thumbnailSource('l2d://gallery/assets/skins/060.jpg'), null);
  assert.equal(policy.thumbnailSource('l2d://other/thumbs/assets/skins/060.jpg'), null);
  assert.equal(policy.thumbnailSource('https://gallery/thumbs/assets/skins/060.jpg'), null);
});

test('thumbnails are made once, cached in .desktop-data and refreshed when the artwork changes', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'l2d-thumbs-'));
  try {
    const source = path.join(root, 'assets/skins/060.jpg');
    fs.mkdirSync(path.dirname(source), { recursive: true });
    fs.writeFileSync(source, 'original');
    let calls = 0;
    const cache = new thumbs.ThumbCache(root, { resize: async (file, width) => { calls++; assert.equal(file, source); assert.equal(width, thumbs.THUMB_WIDTH); return Buffer.from('small'); } });
    const [first, again] = await Promise.all([cache.fileFor(source, 'assets/skins/060.jpg'), cache.fileFor(source, 'assets/skins/060.jpg')]);
    assert.equal(first, again);
    assert.equal(calls, 1);
    assert.ok(first.startsWith(path.join(root, '.desktop-data', 'thumbs') + path.sep));
    assert.equal(fs.readFileSync(first, 'utf8'), 'small');
    assert.equal(await cache.fileFor(source, 'assets/skins/060.jpg'), first);
    assert.equal(calls, 1);
    fs.writeFileSync(source, 'a new, longer original');
    const next = await cache.fileFor(source, 'assets/skins/060.jpg');
    assert.notEqual(next, first);
    assert.equal(calls, 2);
    assert.deepEqual(fs.readdirSync(path.join(root, '.desktop-data/thumbs')), [path.basename(next)]);
    // A failed or empty resize falls back to the original file instead of breaking the card.
    const broken = new thumbs.ThumbCache(path.join(root, 'other'), { resize: async () => { throw new Error('decode failed'); } });
    assert.equal(await broken.fileFor(source, 'assets/skins/060.jpg'), source);
    const empty = new thumbs.ThumbCache(path.join(root, 'empty'), { resize: async () => null });
    assert.equal(await empty.fileFor(source, 'assets/skins/060.jpg'), source);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the hidden thumbnail page answers only for its own requests and never outlives the gallery', async () => {
  const { EventEmitter } = await import('node:events');
  const { Thumbnailer, PAGE } = (await import('../desktop/thumbnailer.cjs')).default;
  const ipcMain = new EventEmitter();
  const sent = [];
  const windows = [];
  class FakeWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.destroyed = false;
      const frame = { url: PAGE };
      this.webContents = Object.assign(new EventEmitter(), {
        mainFrame: frame,
        send: (channel, request) => sent.push({ channel, request, frame, sender: this.webContents }),
        setWindowOpenHandler() {}
      });
      windows.push(this);
    }
    loadURL(url) { assert.equal(url, PAGE); return Promise.resolve(); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; this.emit('closed'); }
  }
  const parent = new EventEmitter();
  const root = path.join(os.tmpdir(), 'l2d-thumbnailer');
  const maker = new Thumbnailer({ BrowserWindow: FakeWindow, ipcMain, libraryRoot: root, parent, timeoutMs: 50 });
  assert.throws(() => maker.urlFor(path.join(root, '..', 'outside.jpg')));
  assert.equal(maker.urlFor(path.join(root, 'assets', 'skins', '午夜 1.jpg')), 'l2d://gallery/assets/skins/%E5%8D%88%E5%A4%9C%201.jpg');
  // The page is hidden, sandboxed, isolated and keeps working in the background.
  const first = maker.resize(path.join(root, 'assets/skins/a.jpg'), 480);
  await new Promise(resolve => setImmediate(resolve));
  const prefs = windows[0].options.webPreferences;
  assert.equal(windows[0].options.show, false);
  assert.ok(prefs.sandbox && prefs.contextIsolation && !prefs.nodeIntegration && prefs.backgroundThrottling === false);
  const [request] = sent;
  assert.deepEqual(request.request, { id: 1, url: 'l2d://gallery/assets/skins/a.jpg', width: 480 });
  // A reply from any other sender is ignored; the real one resolves with the JPEG bytes.
  ipcMain.emit('l2d:thumb-reply', { sender: {}, senderFrame: request.frame }, 1, new Uint8Array([0xff, 0xd8, 1, 2]), null);
  ipcMain.emit('l2d:thumb-reply', { sender: request.sender, senderFrame: request.frame }, 1, new Uint8Array([0xff, 0xd8, 1, 2]), null);
  assert.deepEqual([...(await first)], [0xff, 0xd8, 1, 2]);
  // Bytes that are not a JPEG, an error text and silence all reject (the caller falls back).
  const notJpeg = maker.resize(path.join(root, 'assets/skins/b.jpg'), 480);
  const failed = maker.resize(path.join(root, 'assets/skins/c.jpg'), 480);
  await new Promise(resolve => setImmediate(resolve));
  ipcMain.emit('l2d:thumb-reply', { sender: request.sender, senderFrame: request.frame }, 2, new Uint8Array([1, 2, 3, 4]), null);
  ipcMain.emit('l2d:thumb-reply', { sender: request.sender, senderFrame: request.frame }, 3, null, 'decode failed');
  await assert.rejects(notJpeg, /格式无效/);
  await assert.rejects(failed, /decode failed/);
  await assert.rejects(maker.resize(path.join(root, 'assets/skins/d.jpg'), 480), /超时/);
  // Closing the gallery window closes the hidden page and refuses further work.
  const waiting = maker.resize(path.join(root, 'assets/skins/e.jpg'), 480);
  parent.emit('closed');
  await assert.rejects(waiting);
  assert.equal(windows[0].isDestroyed(), true);
  await assert.rejects(maker.resize(path.join(root, 'assets/skins/f.jpg'), 480));
  assert.equal(ipcMain.listenerCount('l2d:thumb-reply'), 0);
});

function isolatedCache(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'l2d-thumb-cache-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'assets', 'skins'), { recursive: true });
  const add = (name, bytes = 'image') => {
    const relative = 'assets/skins/' + name;
    const source = path.join(root, relative);
    fs.writeFileSync(source, bytes);
    return [source, relative];
  };
  return { root, add };
}

test('a late resize never publishes stale data or removes the new thumbnail', async t => {
  const { root, add } = isolatedCache(t);
  const source = add('060.jpg');
  const started = Promise.withResolvers(),
    slow = Promise.withResolvers();
  let calls = 0;
  const cache = new thumbs.ThumbCache(root, {
    resize: async () => {
      if (++calls === 1) {
        started.resolve();
        return slow.promise;
      }
      return Buffer.from('fresh');
    }
  });
  const older = cache.fileFor(...source);
  await started.promise;
  add('060.jpg', 'updated source');
  const fresh = await cache.fileFor(...source);
  slow.resolve(Buffer.from('obsolete'));
  assert.equal(await older, source[0]);
  assert.equal(await cache.fileFor(...source), fresh);
  assert.equal(fs.readFileSync(fresh, 'utf8'), 'fresh');
  assert.equal(calls, 2);
  assert.deepEqual(fs.readdirSync(cache.folder), [path.basename(fresh)]);
});

test('cold requests share one directory scan, warm hits skip it and restart cleanup is selective', async t => {
  const { root, add } = isolatedCache(t);
  const sources = Array.from({ length: 40 }, (_, i) => add(i + '.jpg'));
  let calls = 0;
  const options = { resize: async () => Buffer.from(String(++calls)) };
  const cache = new thumbs.ThumbCache(root, options);
  const scan = t.mock.method(cache, 'scan');
  const first = await Promise.all(sources.map(source => cache.fileFor(...source)));
  assert.equal(scan.mock.callCount(), 1);
  assert.equal(calls, sources.length);
  const reopened = new thumbs.ThumbCache(root, options);
  const rescan = t.mock.method(reopened, 'scan');
  assert.deepEqual(await Promise.all(sources.map(source => reopened.fileFor(...source))), first);
  assert.equal(rescan.mock.callCount(), 0);
  const unrelated = path.join(cache.folder, '0.jpg.user-copy.jpg');
  fs.writeFileSync(unrelated, 'keep');
  add('0.jpg', 'new length');
  const changed = await reopened.fileFor(...sources[0]);
  assert.notEqual(changed, first[0]);
  assert.ok(!fs.existsSync(first[0]));
  assert.equal(fs.readFileSync(unrelated, 'utf8'), 'keep');
  fs.truncateSync(first[1], 0);
  assert.equal(await reopened.fileFor(...sources[1]), first[1]);
  assert.ok(fs.statSync(first[1]).size > 0);
  assert.equal(rescan.mock.callCount(), 1);
  assert.equal(calls, sources.length + 2);
});

test('cache write failures fall back to the original and can be retried without leftover temporary files', async t => {
  const { root, add } = isolatedCache(t);
  const source = add('sample.jpg');
  const cache = new thumbs.ThumbCache(root, { resize: async () => Buffer.from('thumbnail') });
  const target = path.join(cache.folder, thumbs.cacheName(source[1], fs.statSync(source[0])));
  fs.mkdirSync(target, { recursive: true });
  assert.equal(await cache.fileFor(...source), source[0]);
  assert.deepEqual(fs.readdirSync(cache.folder), [path.basename(target)]);
  fs.rmdirSync(target);
  assert.equal(await cache.fileFor(...source), target);
  assert.equal(fs.readFileSync(target, 'utf8'), 'thumbnail');
  assert.equal(cache.pending.size, 0);
});

test('different Unicode filenames with identical sizes and dates never share a cache entry', () => {
  const stat = { size: 100, mtimeMs: 500 };
  assert.notEqual(thumbs.cacheName('assets/skins/甲.jpg', stat), thumbs.cacheName('assets/skins/乙.jpg', stat));
  assert.equal(thumbs.cacheName('assets/skins/060.jpg', stat), '060.jpg.100-500.jpg');
});
