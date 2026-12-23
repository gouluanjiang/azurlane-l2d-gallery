// Small copies of the artwork for the card grid, made on this computer on first use and kept in
// .desktop-data/thumbs (never in the repository). The grid shows hundreds of 1000 x 1500 images;
// decoding those at full size is what makes scrolling and hover effects stutter.
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');

const THUMB_WIDTH = 480;
const PREFIX = 'thumbs/';

// 'thumbs/assets/skins/060.jpg' -> 'assets/skins/060.jpg'; anything else is not a thumbnail request.
function thumbSource(relative) {
  if (typeof relative !== 'string' || !relative.startsWith(PREFIX)) return null;
  const source = relative.slice(PREFIX.length);
  return /^assets\/skins\/[^/\\:]+\.(?:png|jpe?g|webp)$/i.test(source) ? source : null;
}

// The cache name carries the source size and time, so a re-downloaded image gets a fresh thumbnail.
const cacheBase = relative => encodeURIComponent(path.basename(relative));
function cacheName(sourceRelative, stat) {
  return `${cacheBase(sourceRelative)}.${stat.size}-${Math.round(stat.mtimeMs)}.jpg`;
}

class ThumbCache {
  constructor(libraryRoot, { resize } = {}) {
    this.folder = path.join(libraryRoot, '.desktop-data', 'thumbs');
    this.resize = resize;
    this.pending = new Map();
    this.index = null;
  }
  // Only a cache miss needs the directory index. Share a single asynchronous
  // scan across the first batch, and only manage names produced by cacheName.
  async scan() {
    await fs.mkdir(this.folder, { recursive: true });
    const index = new Map();
    for (const file of await fs.readdir(this.folder, { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const base = /^(.+\.(?:png|jpe?g|webp))\.\d+--?\d+\.jpg$/i.exec(file.name)?.[1];
      if (!base) continue;
      if (!index.has(base)) index.set(base, new Set());
      index.get(base).add(file.name);
    }
    return index;
  }
  async fileFor(sourceFile, sourceRelative) {
    const name = cacheName(sourceRelative, await fs.stat(sourceFile));
    if (!this.pending.has(name)) {
      const job = this.load(sourceFile, sourceRelative, name)
        .catch(error => {
          if (error?.code === 'ENOENT') this.index = null;
          return sourceFile;
        })
        .finally(() => this.pending.delete(name));
      this.pending.set(name, job);
    }
    return this.pending.get(name);
  }
  async load(sourceFile, sourceRelative, name) {
    const target = path.join(this.folder, name);
    const cached = await fs.lstat(target).catch(() => null);
    if (cached?.isFile() && cached.size) return target;
    const bytes = await this.resize(sourceFile, THUMB_WIDTH);
    if (!bytes?.length) return sourceFile;
    this.index ??= this.scan().catch(error => {
      this.index = null;
      throw error;
    });
    const index = await this.index;
    const base = cacheBase(sourceRelative);
    const previous = index.get(base);
    const temp = path.join(this.folder, randomUUID() + '.tmp');
    try {
      await fs.writeFile(temp, bytes, { flag: 'wx' });
      // A sync may have replaced the source while the worker was decoding.
      // Never publish the old job or let it prune the newer thumbnail.
      if (cacheName(sourceRelative, await fs.stat(sourceFile)) !== name) {
        await fs.unlink(temp);
        return sourceFile;
      }
      await fs.rename(temp, target);
    } catch (error) {
      await fs.unlink(temp).catch(() => {});
      throw error;
    }
    index.set(base, new Set([name]));
    for (const old of previous || []) {
      if (old !== name) await fs.unlink(path.join(this.folder, old)).catch(() => {});
    }
    return target;
  }
}

module.exports = { ThumbCache, thumbSource, cacheName, THUMB_WIDTH };
