// Makes card thumbnails away from the main process. A hidden page decodes, scales and
// encodes the artwork in a Web Worker (createImageBitmap + OffscreenCanvas); the main process
// only passes the address in and the finished JPEG bytes out. Decoding a 2048 x 3072 artwork
// with nativeImage held the main process for about 80-100 ms per card, so the first look at
// the grid froze the window for seconds. Any failure here falls back to the caller's resize.
const path = require('node:path');

const PAGE = 'l2d://gallery/desktop/thumbnailer.html';
const TIMEOUT_MS = 20000;
const PARALLEL = 2;
const MAX_BYTES = 8 * 1024 * 1024;

class Thumbnailer {
  constructor({ BrowserWindow, ipcMain, libraryRoot, parent, timeoutMs = TIMEOUT_MS }) {
    Object.assign(this, { BrowserWindow, ipcMain, libraryRoot: path.resolve(libraryRoot), parent, timeoutMs });
    this.window = null;
    this.ready = null;
    this.sequence = 0;
    this.pending = new Map();
    this.queue = [];
    this.running = 0;
    this.closed = false;
    this.onReply = (event, id, bytes, error) => {
      if (!this.window || this.window.isDestroyed() || event.sender !== this.window.webContents) return;
      if (event.senderFrame !== this.window.webContents.mainFrame || event.senderFrame.url !== PAGE) return;
      const job = this.pending.get(id);
      if (!job) return;
      this.finish(id, error || !(bytes instanceof Uint8Array) ? new Error(error || '缩略图生成失败') : null, bytes);
    };
    ipcMain.on('l2d:thumb-reply', this.onReply);
    // The hidden page must never keep the app running after the gallery window is closed.
    parent.once('closed', () => this.close());
  }
  // 'assets/skins/060.jpg' under the library root -> the address the hidden page fetches.
  urlFor(file) {
    const relative = path.relative(this.libraryRoot, path.resolve(file));
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('不在图鉴目录中');
    return 'l2d://gallery/' + relative.split(path.sep).map(encodeURIComponent).join('/');
  }
  resize(file, width) {
    if (this.closed) return Promise.reject(new Error('已关闭'));
    return new Promise((resolve, reject) => {
      this.queue.push({ url: this.urlFor(file), width, resolve, reject });
      this.pump();
    });
  }
  pump() {
    while (this.running < PARALLEL && this.queue.length) {
      const job = this.queue.shift();
      this.running++;
      const id = ++this.sequence;
      job.timer = setTimeout(() => this.finish(id, new Error('缩略图生成超时')), this.timeoutMs);
      this.pending.set(id, job);
      this.open()
        .then(window => window.webContents.send('l2d:thumb-request', { id, url: job.url, width: job.width }))
        .catch(error => this.finish(id, error));
    }
  }
  finish(id, error, bytes) {
    const job = this.pending.get(id);
    if (!job) return;
    this.pending.delete(id);
    clearTimeout(job.timer);
    this.running--;
    if (!error && (bytes.length < 4 || bytes.length > MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8))
      error = new Error('缩略图格式无效');
    if (error) job.reject(error);
    else job.resolve(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    this.pump();
  }
  open() {
    if (this.closed) return Promise.reject(new Error('已关闭'));
    if (this.window && !this.window.isDestroyed()) return this.ready;
    const window = new this.BrowserWindow({
      show: false,
      width: 64,
      height: 64,
      webPreferences: {
        preload: path.join(__dirname, 'thumbnailer-preload.cjs'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        spellcheck: false,
        backgroundThrottling: false
      }
    });
    this.window = window;
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', event => event.preventDefault());
    contents.on('will-attach-webview', event => event.preventDefault());
    const fail = () => {
      if (this.window === window) this.window = null;
      for (const id of [...this.pending.keys()]) this.finish(id, new Error('缩略图页面已退出'));
    };
    contents.on('render-process-gone', () => {
      fail();
      if (!window.isDestroyed()) window.destroy();
    });
    window.on('closed', fail);
    this.ready = window.loadURL(PAGE).then(() => window);
    this.ready.catch(() => {
      if (!window.isDestroyed()) window.destroy();
    });
    return this.ready;
  }
  close() {
    this.closed = true;
    this.ipcMain.removeListener('l2d:thumb-reply', this.onReply);
    for (const job of this.queue.splice(0)) job.reject(new Error('已关闭'));
    for (const id of [...this.pending.keys()]) this.finish(id, new Error('已关闭'));
    if (this.window && !this.window.isDestroyed()) this.window.destroy();
    this.window = null;
  }
}

module.exports = { Thumbnailer, PAGE };
