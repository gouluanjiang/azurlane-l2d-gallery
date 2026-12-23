const fs = require('node:fs');
const path = require('node:path');

// Only a first launch may default to automatic network requests.
function updateSettings(root) {
  const file = path.join(root, '.desktop-data/auto-update.json');
  function readSettings() {
    let value = {};
    try {
      value = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        ['autoSync', 'autoTryout'].some(key => key in value && typeof value[key] !== 'boolean')
      )
        throw new Error('format');
    } catch (error) {
      if (error.code !== 'ENOENT')
        return {
          autoSync: false,
          autoTryout: false,
          error: '无法读取 .desktop-data/auto-update.json，已暂停自动更新。请检查文件后重启图鉴。'
        };
    }
    return {
      autoSync: value.autoSync !== false,
      autoTryout: value.autoTryout !== false,
      lastAutoSync: value.lastAutoSync || null,
      lastAutoTryout: value.lastAutoTryout || null,
      lastReleaseCheck: value.lastReleaseCheck || null,
      latestRelease: value.latestRelease || null
    };
  }
  function writeSettings(patch) {
    const current = readSettings();
    if (current.error) throw new Error(current.error);
    const next = { ...current, ...patch };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2) + '\n');
    fs.renameSync(file + '.tmp', file);
    return next;
  }
  return { readSettings, writeSettings };
}

// Keep independent stages separate until both results are known. Only progress
// events are transient; the last event must include any earlier failure.
async function checkModels({ sync, pending, verify, publish }) {
  const status = {
    operation: 'tryout',
    auto: true,
    phase: 'running',
    lines: [],
    message: `正在为 ${pending.length} 款待核对皮肤查找试玩模型…`
  };
  function progress(message) {
    publish(
      sync?.phase === 'error'
        ? { ...status, message: `${sync.message} · ${message}`, lines: [sync.message, ...sync.lines, ...status.lines] }
        : { ...status, message }
    );
  }
  progress(status.message);
  let opened = 0;
  try {
    const result = await verify(pending, {
      progress: line => {
        status.lines = [...status.lines, line].slice(-70);
        progress(line);
      }
    });
    opened = result.opened.length;
    const count = result.unresolved.length;
    status.phase = 'success';
    status.message = opened
      ? `试玩台已自动开放 ${opened} 款新皮肤${count ? `，${count} 款仍待核对` : ''}`
      : `${count} 款新皮肤暂未找到试玩模型，之后会再试`;
    status.lines = [...status.lines, ...result.unresolved.map(s => `待核对：${s.character}「${s.name}」 ${s.reason}`)];
  } catch (error) {
    status.phase = 'error';
    status.message = `试玩模型自动核对未完成：${error.message}`;
  }
  if (sync) {
    if (sync.phase === 'error') status.phase = 'error';
    status.lines = [sync.message, ...sync.lines, ...status.lines, status.message];
    status.message = `${sync.message} · ${status.message}`;
  }
  publish(status);
  return opened;
}
module.exports = { checkModels, updateSettings };
