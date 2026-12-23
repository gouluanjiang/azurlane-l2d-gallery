// Keep IDs absent from the current catalog: a rollback may bring them back.
const fs = require('node:fs');
const path = require('node:path');

const MAX_FAVORITES = 5000;
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id);

function replaceFile(file, contents) {
  const temp = file + '.tmp';
  fs.writeFileSync(temp, contents, { flush: true });
  fs.renameSync(temp, file);
}

class FavoritesStore {
  constructor(libraryRoot) {
    this.file = path.join(libraryRoot, '.desktop-data/favorites.json');
  }

  read() {
    let raw;
    try {
      raw = fs.readFileSync(this.file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' && !fs.existsSync(this.file + '.bak')) return { ids: [] };
      throw new Error('无法读取收藏，请检查文件和备份后重试。', { cause: error });
    }
    let value;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new Error('无法解析收藏文件，已停止写入。');
    }
    if (
      value?.schemaVersion !== 1 ||
      !Array.isArray(value.ids) ||
      !value.ids.every(validId) ||
      value.ids.length > MAX_FAVORITES
    )
      throw new Error('收藏文件格式异常，已停止写入。');
    return { raw, ids: [...new Set(value.ids)] };
  }

  list() {
    return this.read().ids;
  }

  // Keep the player available without enabling edits.
  listOrNull() {
    try {
      return this.list();
    } catch {
      return null;
    }
  }

  set(id, on) {
    if (!validId(id)) throw new Error('无效的皮肤编号');
    if (typeof on !== 'boolean') throw new Error('无效的收藏状态');
    const previous = this.read();
    if (on ? previous.ids.at(-1) === id : !previous.ids.includes(id)) return previous.ids;
    const ids = previous.ids.filter(item => item !== id);
    if (on) {
      if (ids.length >= MAX_FAVORITES) throw new Error('收藏数量已达上限');
      ids.push(id);
    }
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    if (previous.raw) replaceFile(this.file + '.bak', previous.raw);
    replaceFile(this.file, JSON.stringify({ schemaVersion: 1, ids }, null, 2) + '\n');
    return ids;
  }
}

module.exports = { FavoritesStore, MAX_FAVORITES };
