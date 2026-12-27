// Only the main process knows the program directory and the asset URL.
// A portable update replaces the launcher and .desktop, never the user's library.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { setTimeout: delay } = require('node:timers/promises');
const { releaseFrom, isNewer, fetchReleaseInfo } = require('./release-check.cjs');

const repo = 'https://github.com/gouluanjiang/azurlane-l2d-gallery/releases/';
const prefix = '.l2d-upgrade-';
const name = '碧蓝航线图鉴.exe';

function packageFrom(json, current) {
  const release = releaseFrom(json);
  if (!release || !isNewer(release.version, current)) return null;
  const { version } = release;
  const tag = 'v' + version;
  const file = 'azurlane-l2d-gallery-' + version + '-win-x64.zip';
  const url = repo + 'download/' + tag + '/' + file;
  const assets = (json.assets || []).filter(a => a.name === file);
  const asset = assets[0];
  if (
    json.tag_name !== tag ||
    release.url !== repo + 'tag/' + tag ||
    assets.length !== 1 ||
    asset.state !== 'uploaded' ||
    asset.browser_download_url !== url ||
    !Number.isSafeInteger(asset.size) ||
    asset.size < 1 ||
    asset.size > 512 * 1024 * 1024 ||
    !/^sha256:[0-9a-f]{64}$/.test(asset.digest)
  )
    throw new Error('发行包缺失或校验信息不完整，请稍后重试。');
  return { version, url, size: asset.size, hash: asset.digest.slice(7) };
}

// GitHub normally redirects once to a time-limited release asset URL. Do not
// forward cookies, account credentials or the signed URL to the renderer or log.
async function download(asset, destination, { fetchImpl, signal, progress }) {
  let address = asset.url;
  const timeout = AbortSignal.any([signal, AbortSignal.timeout(30 * 60 * 1000)]);
  for (let i = 0; i < 3; i++) {
    const response = await fetchImpl(address, { redirect: 'manual', credentials: 'omit', signal: timeout });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const next = new URL(response.headers.get('location'));
      if (next.origin !== 'https://release-assets.githubusercontent.com' || next.username || next.password || next.hash)
        throw new Error('发行包下载地址异常。');
      address = next.href;
      continue;
    }
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel();
      throw new Error('下载发行包失败，HTTP ' + response.status);
    }
    const hash = createHash('sha256');
    let bytes = 0,
      last = -1;
    await pipeline(
      response.body,
      async function* count(source) {
        for await (const chunk of source) {
          bytes += chunk.length;
          if (bytes > asset.size) throw new Error('发行包超过预期大小。');
          hash.update(chunk);
          const percent = Math.floor((bytes * 100) / asset.size);
          if (percent !== last) {
            last = percent;
            progress(percent);
          }
          yield chunk;
        }
      },
      fs.createWriteStream(destination, { flags: 'wx' }),
      { signal: timeout }
    );
    if (bytes !== asset.size || hash.digest('hex') !== asset.hash) throw new Error('发行包校验失败，原程序未更改。');
    return;
  }
  throw new Error('发行包重定向次数过多。');
}

// Keep the old gallery running until the independent helper has checked and
// extracted the ZIP. It may swap the two program paths only after "install"
// is written AND the exact parent process exits.
async function prepare(root, asset, options) {
  const token = randomUUID();
  const dir = path.join(root, prefix + token);
  const helper = path.join(dir, 'ProgramUpdate.exe');
  await fs.promises.mkdir(dir);
  let child;
  try {
    options.progress(0);
    await download(asset, path.join(dir, 'package.zip'), options);
    options.progress(null);
    options.signal.throwIfAborted();
    await fs.promises.copyFile(
      path.join(root, '.desktop', 'resources', 'ProgramUpdate.exe'),
      helper,
      fs.constants.COPYFILE_EXCL
    );
    child = spawn(helper, [String(process.pid), asset.version, asset.hash], {
      cwd: dir,
      detached: true,
      windowsHide: true,
      stdio: 'ignore'
    });
    let failed = false;
    child.once('error', () => {
      failed = true;
    });
    const end = Date.now() + 120000;
    while (!fs.existsSync(path.join(dir, 'ready'))) {
      if (failed || child.exitCode !== null || Date.now() > end)
        throw new Error('无法准备升级，请检查文件权限和可用空间。');
      await delay(150);
    }
    options.signal.throwIfAborted();
    if (child.exitCode !== null) throw new Error('更新程序已退出。');
    fs.writeFileSync(path.join(dir, 'install'), '1', { flag: 'wx' });
    child.unref();
  } catch (error) {
    if (child?.pid && child.exitCode === null) {
      fs.writeFileSync(path.join(dir, 'cancel'), '1');
      await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(3000)]);
    }
    // Only this run's new random staging directory. No install was authorized.
    if (!child?.pid || child.exitCode !== null)
      await fs.promises.rm(dir, { force: true, recursive: true }).catch(() => {});
    throw error;
  }
}

function acknowledge(root, token, version) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(token || '')) return;
  const dir = path.join(root, prefix + token);
  if (!fs.existsSync(path.join(dir, 'install')) || fs.lstatSync(dir).isSymbolicLink()) return;
  fs.writeFileSync(path.join(dir, 'started.tmp'), version, { flag: 'wx' });
  fs.renameSync(path.join(dir, 'started.tmp'), path.join(dir, 'started'));
  // The helper holds the previous runtime until it receives this acknowledgment.
  // Only clean this transaction after the helper confirms the handoff and exits.
  setTimeout(async () => {
    try {
      if ((await fs.promises.readFile(path.join(dir, 'complete'), 'utf8')) !== version) return;
      if ((await fs.promises.lstat(dir)).isSymbolicLink()) return;
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch {
      // Leave the backup intact on an interrupted handoff or a locked file.
    }
  }, 5000).unref();
}

function programUpdater({ root, version, fetchImpl, publish, confirm, quit, blocked, executable = process.execPath }) {
  let controller = null;
  const check = async () =>
    packageFrom(await fetchReleaseInfo({ fetchImpl, userAgent: 'AzurLaneL2DGallery/' + version }), version);
  return {
    get busy() {
      return !!controller;
    },
    cancel() {
      controller?.abort();
    },
    async check() {
      const asset = await check();
      return asset ? { version: asset.version, size: asset.size } : null;
    },
    async install(requested) {
      if (controller || blocked()) throw new Error('正在更新图鉴或核对模型，请稍后重试。');
      if (process.platform !== 'win32' || path.resolve(executable) !== path.join(root, '.desktop', name))
        throw new Error('请从 Windows 便携版启动图鉴。');
      controller = new AbortController();
      try {
        const asset = await check();
        if (!asset || asset.version !== requested) throw new Error('可用版本已变化，请重新检查。');
        if (!(await confirm(asset))) return false;
        const progress = percent => publish({ version: asset.version, percent });
        await prepare(root, asset, { fetchImpl, signal: controller.signal, progress });
        quit();
        return true;
      } finally {
        controller = null;
      }
    }
  };
}

module.exports = { packageFrom, download, programUpdater, acknowledge };
