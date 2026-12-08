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
